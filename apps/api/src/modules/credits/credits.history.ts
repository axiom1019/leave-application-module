/*
 * Transaction details for each leave credit, with no database: every amount earned and every amount
 * deducted, oldest first, with the balance after each one (like the leave card). Built from the same
 * inputs and rules as the credits table (credits.rules.ts), so each history ends at the "Available"
 * figure of its line.
 */
import {
  cocExpiresOn,
  cocLapsedOn,
  CREDIT_RULES,
  formatLongDate,
  type ApplicationStatus,
  type CreditHistoryDto,
  type CreditTransaction,
  type LeaveTypeCode,
} from '@leave/shared';
import {
  buildCredits,
  cocLedger,
  ctoHours,
  round3,
  tardinessDays,
  type CreditApp,
  type CreditInputs,
  yearlyOpening,
} from './credits.rules';

const ON_HOLD: ApplicationStatus[] = ['PENDING', 'FOR_FILING', 'FORWARDED'];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const LEAVE_NAMES: Partial<Record<LeaveTypeCode, string>> = {
  VL: 'Vacation leave',
  FL: 'Forced leave',
  SL: 'Sick leave',
  SPL: 'Special privilege leave',
  SOLO: 'Solo parent leave',
  WELLNESS: 'Wellness leave',
  CTO: 'Compensatory time-off',
};

/** 'YYYY-MM' → "November 2026" */
function monthLabel(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** The last day of the month of an ISO date or 'YYYY-MM'. */
function lastDayOf(month: string): string {
  const [year, mm] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, mm, 0)).toISOString().slice(0, 10);
}

/** Every month-end after `from` up to and including `to`: the days 1.25 of VL and SL is earned. */
export function monthEndsBetween(from: string, to: string): string[] {
  const ends: string[] = [];
  for (let month = from.slice(0, 7); lastDayOf(month) <= to; month = nextMonth(month)) {
    const end = lastDayOf(month);
    if (end > from) {
      ends.push(end);
    }
  }
  return ends;
}

function nextMonth(month: string): string {
  const [year, mm] = month.split('-').map(Number) as [number, number];
  return mm === 12 ? `${year + 1}-01` : `${year}-${String(mm + 1).padStart(2, '0')}`;
}

/** A transaction before the running balance is worked out. `order` keeps earnings before deductions on one day. */
interface Entry {
  date: string;
  order: number;
  description: string;
  reference: string;
  amount: number;
  onHold: boolean;
}

const EARN = 0;
const DEDUCT = 1;
const LAPSE = 2;

function withBalances(entries: Entry[]): CreditTransaction[] {
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.reference.localeCompare(b.reference),
  );
  let balance = 0;
  return sorted.map((entry) => {
    balance = round3(balance + entry.amount);
    return {
      date: entry.date,
      description: entry.description,
      reference: entry.reference,
      earned: entry.amount > 0 ? round3(entry.amount) : 0,
      deducted: entry.amount < 0 ? round3(-entry.amount) : 0,
      balance,
      onHold: entry.onHold,
    };
  });
}

function plural(value: number, unit: string): string {
  const rounded = round3(value);
  return `${rounded} ${unit}${rounded === 1 ? '' : 's'}`;
}

/** A leave application taken from a credit. */
function leaveEntry(app: CreditApp, amount: number, extra = ''): Entry {
  const held = ON_HOLD.includes(app.status);
  const first = app.dates[0] ?? app.filedOn;
  const last = app.dates[app.dates.length - 1] ?? first;
  const count = app.leaveType === 'CTO' ? plural(ctoHours(app), 'hour') : plural(app.workingDays, 'day');
  const span = last === first ? count : `${count} until ${formatLongDate(last)}`;
  const name = LEAVE_NAMES[app.leaveType] ?? app.leaveType;
  return {
    date: first,
    order: DEDUCT,
    description: `${name}, ${span}${extra}`,
    reference: app.id ?? '',
    amount: -amount,
    onHold: held,
  };
}

/** VL and SL from the leave card balance, monthly earnings, leave, late/undertime and SL charged to VL. */
function cardHistory(input: CreditInputs, counted: CreditApp[], today: string): { vl: Entry[]; sl: Entry[] } {
  const asOf = input.asOf;
  if (asOf === '') {
    return { vl: [], sl: [] };
  }
  const after = counted.filter((app) => (app.dates[0] ?? '') > asOf);
  const byDate = (a: CreditApp, b: CreditApp) => (a.dates[0] ?? '').localeCompare(b.dates[0] ?? '');
  const vl: Entry[] = [
    {
      date: asOf,
      order: EARN,
      description: 'Balance from the leave card',
      reference: '',
      amount: input.vlBalance,
      onHold: false,
    },
  ];
  const sl: Entry[] = [
    {
      date: asOf,
      order: EARN,
      description: 'Balance from the leave card',
      reference: '',
      amount: input.slBalance,
      onHold: false,
    },
  ];
  const monthEnds = monthEndsBetween(asOf, today);
  for (const end of monthEnds) {
    const earned = {
      date: end,
      order: EARN,
      description: `Earned for ${monthLabel(end.slice(0, 7))}`,
      reference: '',
      amount: CREDIT_RULES.monthlyAccrual,
      onHold: false,
    };
    vl.push(earned);
    sl.push({ ...earned });
  }

  for (const app of after.filter((row) => row.leaveType === 'VL' || row.leaveType === 'FL')) {
    vl.push(leaveEntry(app, app.creditDays));
  }

  const asOfMonth = asOf.slice(0, 7);
  for (const entry of input.tardiness) {
    if (entry.month > asOfMonth) {
      const remarks = entry.remarks === '' ? '' : ` (${entry.remarks})`;
      vl.push({
        date: lastDayOf(entry.month),
        order: DEDUCT,
        description: `Late and undertime for ${monthLabel(entry.month)}: ${plural(entry.minutes, 'minute')}${remarks}`,
        reference: '',
        amount: -tardinessDays(entry.minutes),
        onHold: false,
      });
    }
  }

  // Sick leave beyond the SL balance is charged to VL, the same totals as the credits table: the
  // excess of approved SL first, then of SL on hold, taken from the latest applications.
  const slEarned = input.slBalance + monthEnds.length * CREDIT_RULES.monthlyAccrual;
  const slApproved = after.filter((app) => app.leaveType === 'SL' && app.status === 'APPROVED').sort(byDate);
  const slHeld = after.filter((app) => app.leaveType === 'SL' && ON_HOLD.includes(app.status)).sort(byDate);
  const sum = (apps: CreditApp[]) => apps.reduce((total, app) => total + app.creditDays, 0);
  const overUsed = Math.max(0, sum(slApproved) - slEarned);
  const overHeld = Math.max(0, sum(slApproved) + sum(slHeld) - slEarned) - overUsed;
  const charge = (apps: CreditApp[], excess: number) => {
    let left = round3(excess);
    for (const app of [...apps].reverse()) {
      const toVl = round3(Math.min(left, app.creditDays));
      left = round3(left - toVl);
      const toSl = round3(app.creditDays - toVl);
      if (toSl > 0 || toVl === 0) {
        sl.push(leaveEntry(app, toSl, toVl > 0 ? `, ${plural(toVl, 'day')} charged to vacation leave` : ''));
      }
      if (toVl > 0) {
        vl.push(leaveEntry(app, toVl, ', sick leave beyond the sick leave balance'));
      }
    }
  };
  charge(slApproved, overUsed);
  charge(slHeld, overHeld);
  return { vl, sl };
}

/** A yearly allowance (FL, SPL, solo parent, wellness): the allowance on January 1, less leave that year. */
function yearlyHistory(
  code: LeaveTypeCode,
  allowance: number,
  counted: CreditApp[],
  year: string,
  creditDays: boolean,
  opening: { asOf: string; usedBefore: number } | null = null,
): Entry[] {
  const entries: Entry[] = [
    {
      date: `${year}-01-01`,
      order: EARN,
      description: `Allowance for ${year}`,
      reference: '',
      amount: allowance,
      onHold: false,
    },
  ];
  // HR's summary already covers leave up to its date (Ace, 2026-12-18).
  if (opening !== null) {
    entries.push({
      date: opening.asOf,
      order: DEDUCT,
      description: `Used by ${formatLongDate(opening.asOf)} (leave card)`,
      reference: '',
      amount: -opening.usedBefore,
      onHold: false,
    });
  }
  for (const app of counted) {
    const day = app.dates[0] ?? app.filedOn;
    if (app.leaveType === code && day.slice(0, 4) === year && (opening === null || day > opening.asOf)) {
      entries.push(
        leaveEntry(
          app,
          creditDays ? app.creditDays : app.workingDays,
          code === 'FL' ? ', also taken from vacation leave' : '',
        ),
      );
    }
  }
  return entries;
}

/** CTO: COC earned, CTO taken, HR's deductions and COC that lapsed unused. 8 hours make a day. */
function ctoHistory(input: CreditInputs, counted: CreditApp[], today: string): Entry[] {
  const perDay = CREDIT_RULES.hoursPerDay;
  const entries: Entry[] = [];
  for (const entry of input.coc) {
    if (entry.hours > 0) {
      const overtime =
        entry.overtimeHours === null || entry.overtimeHours === undefined
          ? ''
          : ` from ${plural(entry.overtimeHours, 'hour')} of overtime`;
      entries.push({
        date: entry.earnedOn,
        order: EARN,
        description: `COC earned: ${plural(entry.hours, 'hour')}${overtime}${entry.reference === '' ? '' : ` (${entry.reference})`}`,
        reference: '',
        amount: entry.hours / perDay,
        onHold: false,
      });
    } else if (entry.hours < 0) {
      entries.push({
        date: entry.earnedOn,
        order: DEDUCT,
        description: `CTO deducted by HR: ${plural(-entry.hours, 'hour')}${entry.reference === '' ? '' : ` (${entry.reference})`}`,
        reference: '',
        amount: entry.hours / perDay,
        onHold: false,
      });
    }
  }
  for (const app of counted.filter((row) => row.leaveType === 'CTO')) {
    const hours = ctoHours(app);
    entries.push(leaveEntry(app, hours / perDay));
  }
  const approvedCto = counted.filter((app) => app.leaveType === 'CTO' && app.status === 'APPROVED');
  const { left } = cocLedger(input.coc, approvedCto);
  for (const entry of input.coc) {
    const unused = left.get(entry.entryId) ?? 0;
    if (entry.hours > 0 && unused > 0 && cocLapsedOn(entry.earnedOn, today)) {
      entries.push({
        date: cocExpiresOn(entry.earnedOn),
        order: LAPSE,
        description: `COC earned ${formatLongDate(entry.earnedOn)} lapsed: ${plural(unused, 'hour')} unused`,
        reference: '',
        amount: -unused / perDay,
        onHold: false,
      });
    }
  }
  return entries;
}

/** One person's transaction details for every line of their credits table, as of `today`. */
export function buildHistory(input: CreditInputs, today: string): CreditHistoryDto[] {
  const counted = input.apps.filter((app) => app.status === 'APPROVED' || ON_HOLD.includes(app.status));
  const year = today.slice(0, 4);
  const card = input.employmentType === 'COS' ? { vl: [], sl: [] } : cardHistory(input, counted, today);
  const cardNote =
    input.asOf === ''
      ? 'HR has not entered the balance from the leave card yet.'
      : `From the leave card balance as of ${formatLongDate(input.asOf)}.`;
  const yearNote = `Leave taken in ${year}.`;

  return buildCredits(input, today).lines.map((line): CreditHistoryDto => {
    let entries: Entry[];
    let note = yearNote;
    switch (line.code) {
      case 'VL':
        entries = card.vl;
        note = cardNote;
        break;
      case 'SL':
        entries = card.sl;
        note = cardNote;
        break;
      case 'FL':
        entries = yearlyHistory(
          'FL',
          CREDIT_RULES.forcedLeaveDays,
          counted,
          year,
          true,
          yearlyOpening(input, 'FL', year),
        );
        break;
      case 'SPL':
        entries = yearlyHistory(
          'SPL',
          CREDIT_RULES.splDays,
          counted,
          year,
          false,
          yearlyOpening(input, 'SPL', year),
        );
        break;
      case 'SOLO':
        entries = yearlyHistory('SOLO', CREDIT_RULES.soloParentDays, counted, year, false);
        break;
      case 'WELLNESS':
        entries = yearlyHistory(
          'WELLNESS',
          CREDIT_RULES.wellnessDays,
          counted,
          year,
          false,
          yearlyOpening(input, 'WELLNESS', year),
        );
        break;
      case 'CTO':
        entries = ctoHistory(input, counted, today);
        note = `Every COC recorded and every CTO taken. ${CREDIT_RULES.hoursPerDay} COC hours make a day.`;
        break;
    }
    return { code: line.code, label: line.label, note, transactions: withBalances(entries) };
  });
}
