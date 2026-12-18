/*
 * Leave credit arithmetic, with no database: what each person has left. Ported from the GAS app's
 * credits.ts. Regular staff: VL and SL from the leave card balance HR entered, plus 1.25 a month since,
 * less approved leave and late/undertime; FL, SPL, solo parent and wellness are yearly allowances.
 * Everyone: CTO from COC hours (8 to a day, lapsing after Dec 31 of the next year, oldest used first). Leave filed but not
 * yet decided is "on hold" and already counts against what is available.
 */
import {
  cocLapsedOn,
  CREDIT_RULES,
  formatLongDate,
  type ApplicationStatus,
  type CreditLine,
  type CreditsDto,
  type EmploymentType,
  type LeaveTypeCode,
  SL_FROM_VL,
} from '@leave/shared';

/** What the credit rules need to know about an application. */
export interface CreditApp {
  /** The leave application number ('' in tests that don't need it). */
  id?: string;
  leaveType: LeaveTypeCode;
  status: ApplicationStatus;
  filedOn: string;
  dates: string[];
  workingDays: number;
  creditDays: number;
  /** CTO hours the applicant chose, if any. */
  hours: number | undefined;
}

export interface CocRow {
  entryId: string;
  earnedOn: string;
  /** Positive: COC earned. Negative: CTO hours HR deducted by hand. */
  hours: number;
  reference: string;
  /** Overtime hours rendered, when the COC was worked out from overtime (counts toward the monthly cap). */
  overtimeHours?: number | null;
}

export interface TardinessRow {
  entryId: string;
  /** 'YYYY-MM' */
  month: string;
  minutes: number;
  remarks: string;
}

/** Everything about one person that their credits are worked out from. */
export interface CreditInputs {
  employeeId: string;
  employeeName: string;
  divisionName: string;
  divisionCode: string;
  employmentType: EmploymentType;
  soloParent: boolean;
  /** True if the person is, or has ever been set to, a compressed week. */
  compressedAny: boolean;
  /** The leave card balance HR entered; asOf '' if none yet. */
  asOf: string;
  vlBalance: number;
  slBalance: number;
  /** Days of the yearly allowance left on asOf (HR's summary); null = not given. */
  splLeft: number | null;
  flLeft: number | null;
  wellnessLeft: number | null;
  apps: CreditApp[];
  coc: CocRow[];
  tardiness: TardinessRow[];
}

const ON_HOLD: ApplicationStatus[] = ['PENDING', 'FOR_FILING', 'FORWARDED'];

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** The same day `months` later, clamped to the last day of that month. */
export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return first.toISOString().slice(0, 10);
}

/** How many month-ends fall on or before the date. */
function monthEndsUpTo(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let count = year * 12 + month;
  if (day < lastDay) {
    count -= 1;
  }
  return count;
}

/** Months of credit earned after `from` up to `to`: credits are earned at the end of each month. */
export function monthsBetween(from: string, to: string): number {
  if (from === '' || to <= from) {
    return 0;
  }
  return Math.max(0, monthEndsUpTo(to) - monthEndsUpTo(from));
}

/** Late and undertime in days of VL: hours / 8 + minutes / 480 (CSC MC No. 16, s. 2010). */
export function tardinessDays(minutes: number): number {
  return round3(minutes / 60 / CREDIT_RULES.hoursPerDay);
}

/** COC hours a CTO application uses: the hours chosen, or whole days for older ones. */
export function ctoHours(app: CreditApp): number {
  if (app.hours !== undefined) {
    return app.hours;
  }
  return app.workingDays * CREDIT_RULES.hoursPerDay;
}

/** Hours taken from one earned COC by one CTO or deduction. */
export interface CocTaken {
  entryId: string;
  date: string;
  reference: string;
  hours: number;
}

/**
 * Takes approved CTO and HR's deductions from the COCs, oldest first, using only COCs earned on or
 * before the date and not lapsed by then. Returns each earned entry's remaining hours, and what each
 * use took from which entry (for the back of the Certificate of COC Earned).
 */
export function cocLedger(
  coc: CocRow[],
  approvedCto: CreditApp[],
): { left: Map<string, number>; taken: CocTaken[] } {
  const earned = coc
    .filter((entry) => entry.hours > 0)
    .sort((a, b) => a.earnedOn.localeCompare(b.earnedOn) || a.entryId.localeCompare(b.entryId));
  const left = new Map(earned.map((entry) => [entry.entryId, entry.hours]));
  const taken: CocTaken[] = [];
  const uses = [
    ...approvedCto.map((app) => ({
      date: app.dates[0] ?? '',
      hours: ctoHours(app),
      reference: app.id ?? '',
    })),
    ...coc
      .filter((entry) => entry.hours < 0)
      .map((entry) => ({ date: entry.earnedOn, hours: -entry.hours, reference: entry.reference })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  for (const use of uses) {
    let need = use.hours;
    for (const entry of earned) {
      if (need <= 0) {
        break;
      }
      const notYetEarned = entry.earnedOn > use.date;
      const lapsed = cocLapsedOn(entry.earnedOn, use.date);
      if (notYetEarned || lapsed) {
        continue;
      }
      const take = Math.min(need, left.get(entry.entryId) ?? 0);
      if (take <= 0) {
        continue;
      }
      left.set(entry.entryId, (left.get(entry.entryId) ?? 0) - take);
      taken.push({ entryId: entry.entryId, date: use.date, reference: use.reference, hours: take });
      need -= take;
    }
  }
  return { left, taken };
}

/** Each earned entry's remaining hours (see cocLedger). */
export function cocRemaining(coc: CocRow[], approvedCto: CreditApp[]): Map<string, number> {
  return cocLedger(coc, approvedCto).left;
}

/** Unused COC hours not lapsed on `today`. */
export function cocBalance(coc: CocRow[], approvedCto: CreditApp[], today: string): number {
  const left = cocRemaining(coc, approvedCto);
  let hours = 0;
  for (const entry of coc) {
    if (entry.hours > 0 && !cocLapsedOn(entry.earnedOn, today)) {
      hours += left.get(entry.entryId) ?? 0;
    }
  }
  return round3(hours);
}

function line(
  code: CreditLine['code'],
  label: string,
  earned: number,
  used: number,
  onHold: number,
  note: string,
): CreditLine {
  return {
    code,
    label,
    earned: round3(earned),
    used: round3(used),
    onHold: round3(onHold),
    available: round3(earned - used - onHold),
    note,
  };
}

const sumDays = (apps: CreditApp[]) => apps.reduce((total, app) => total + app.workingDays, 0);
const sumCreditDays = (apps: CreditApp[]) => apps.reduce((total, app) => total + app.creditDays, 0);
const sumHours = (apps: CreditApp[]) => apps.reduce((total, app) => total + ctoHours(app), 0);

function ctoLine(input: CreditInputs, approved: CreditApp[], held: CreditApp[], today: string): CreditLine {
  const approvedCto = approved.filter((app) => app.leaveType === 'CTO');
  const liveHours = cocBalance(input.coc, approvedCto, today);
  const deducted = input.coc
    .filter((entry) => entry.hours < 0)
    .reduce((total, entry) => total - entry.hours, 0);
  const usedHours = sumHours(approvedCto) + deducted;
  const heldHours = sumHours(held.filter((app) => app.leaveType === 'CTO'));
  const perDay = CREDIT_RULES.hoursPerDay;
  // "Earned" is what is still usable plus what was used, so earned − used = unexpired COC left.
  return line(
    'CTO',
    'Compensatory Time-Off (CTO)',
    (liveHours + usedHours) / perDay,
    usedHours / perDay,
    heldHours / perDay,
    `${round3(liveHours)} hours of unexpired COC left (${perDay} hours = 1 day). COCs lapse after December 31 of the year after they are earned.`,
  );
}

export type YearlyCode = 'SPL' | 'FL' | 'WELLNESS';
const YEARLY: Record<YearlyCode, { left: 'splLeft' | 'flLeft' | 'wellnessLeft'; allowance: number }> = {
  SPL: { left: 'splLeft', allowance: CREDIT_RULES.splDays },
  FL: { left: 'flLeft', allowance: CREDIT_RULES.forcedLeaveDays },
  WELLNESS: { left: 'wellnessLeft', allowance: CREDIT_RULES.wellnessDays },
};

/**
 * What HR's summary says was already used of a yearly allowance (SPL, forced leave, wellness) by the leave
 * card date, for that year only (Ace, 2026-12-18). Leave in the app on or before that date is already in it,
 * so only leave after it counts on top. null = no summary figure for this year: count every leave in the app.
 */
export function yearlyOpening(
  input: Pick<CreditInputs, 'asOf' | 'splLeft' | 'flLeft' | 'wellnessLeft'>,
  code: YearlyCode,
  year: string,
): { asOf: string; usedBefore: number } | null {
  const left = input[YEARLY[code].left];
  if (input.asOf === '' || left === null || input.asOf.slice(0, 4) !== year) {
    return null;
  }
  return { asOf: input.asOf, usedBefore: round3(Math.max(0, YEARLY[code].allowance - left)) };
}

/** One person's credits table, as of `today`. */
export function buildCredits(input: CreditInputs, today: string): CreditsDto {
  const approved = input.apps.filter((app) => app.status === 'APPROVED');
  const held = input.apps.filter((app) => ON_HOLD.includes(app.status));
  const year = today.slice(0, 4);
  const inYear = (app: CreditApp) => (app.dates[0] ?? app.filedOn).slice(0, 4) === year;
  const of = (list: CreditApp[], ...codes: LeaveTypeCode[]) =>
    list.filter((app) => codes.includes(app.leaveType));
  const yearly = (code: LeaveTypeCode, label: string, allowance: number, note: string, count = sumDays) => {
    const opening =
      code === 'SPL' || code === 'FL' || code === 'WELLNESS' ? yearlyOpening(input, code, year) : null;
    const counted = (app: CreditApp) =>
      inYear(app) && (opening === null || (app.dates[0] ?? app.filedOn) > opening.asOf);
    const from =
      opening === null
        ? ''
        : ` ${round3(allowance - opening.usedBefore)} left as of ${formatLongDate(opening.asOf)} (leave card).`;
    return line(
      code as CreditLine['code'],
      label,
      allowance,
      (opening?.usedBefore ?? 0) + count(of(approved, code).filter(counted)),
      count(of(held, code).filter(counted)),
      `${note}${from}`,
    );
  };

  const cto = ctoLine(input, approved, held, today);
  const wellness = yearly(
    'WELLNESS',
    'Wellness Leave',
    CREDIT_RULES.wellnessDays,
    `${CREDIT_RULES.wellnessDays} days for ${year}, not carried over.`,
  );
  const lines: CreditLine[] = [];

  if (input.employmentType === 'COS') {
    lines.push(cto, wellness);
  } else {
    lines.push(...cardLines(input, approved, held, today));
    lines.push(
      yearly(
        'FL',
        'Mandatory/Forced Leave',
        CREDIT_RULES.forcedLeaveDays,
        `${CREDIT_RULES.forcedLeaveDays} days to take in ${year}, taken from vacation leave.`,
        sumCreditDays,
      ),
      yearly(
        'SPL',
        'Special Privilege Leave',
        CREDIT_RULES.splDays,
        `${CREDIT_RULES.splDays} days for ${year}, not carried over.`,
      ),
    );
    if (input.soloParent) {
      lines.push(
        yearly(
          'SOLO',
          'Solo Parent Leave',
          CREDIT_RULES.soloParentDays,
          `${CREDIT_RULES.soloParentDays} days for ${year} (RA 8972), not carried over`,
        ),
      );
    }
    lines.push(wellness, cto);
  }

  return {
    employeeId: input.employeeId,
    employeeName: input.employeeName,
    divisionName: input.divisionName,
    divisionCode: input.divisionCode,
    employmentType: input.employmentType,
    asOf: input.asOf,
    vlBalance: input.vlBalance,
    slBalance: input.slBalance,
    splLeft: input.splLeft,
    flLeft: input.flLeft,
    wellnessLeft: input.wellnessLeft,
    lines,
  };
}

/** VL and SL: the leave card balance, plus 1.25 a month since, less leave and late/undertime after it. */
function cardLines(
  input: CreditInputs,
  approved: CreditApp[],
  held: CreditApp[],
  today: string,
): CreditLine[] {
  const asOf = input.asOf;
  const months = asOf === '' ? 0 : monthsBetween(asOf, today);
  const after = (app: CreditApp) => asOf === '' || (app.dates[0] ?? '') > asOf;
  const of = (list: CreditApp[], ...codes: LeaveTypeCode[]) =>
    list.filter((app) => codes.includes(app.leaveType) && after(app));

  // Late and undertime for months after the leave card date come off VL (earlier ones are in the balance).
  const asOfMonth = asOf.slice(0, 7);
  let lateDays = 0;
  for (const entry of input.tardiness) {
    if (asOf === '' || entry.month > asOfMonth) {
      lateDays += tardinessDays(entry.minutes);
    }
  }
  lateDays = round3(lateDays);

  const perDay = input.compressedAny
    ? ' On a compressed week each leave day takes 1.25 (half day 0.625).'
    : '';
  const earning = (balance: number) => {
    if (asOf === '') {
      return 'HR has not entered the balance from the leave card yet';
    }
    const plural = months === 1 ? '' : 's';
    return `${balance} as of ${formatLongDate(asOf)}, plus ${CREDIT_RULES.monthlyAccrual} a month (${months} month${plural})`;
  };
  const accrued = (balance: number) => (asOf === '' ? 0 : balance + months * CREDIT_RULES.monthlyAccrual);
  let lateNote = '';
  if (lateDays > 0) {
    lateNote = ` and ${lateDays} day${lateDays === 1 ? '' : 's'} for late and undertime`;
  }

  // Sick leave beyond the SL balance is charged to vacation leave (CSC rules; Ace 2026-12-17).
  const slEarned = accrued(input.slBalance);
  let slUsed = sumCreditDays(of(approved, 'SL'));
  let slHeld = sumCreditDays(of(held, 'SL'));
  let overUsed = 0;
  let overHeld = 0;
  if (asOf !== '') {
    overUsed = Math.max(0, slUsed - slEarned);
    overHeld = Math.max(0, slUsed + slHeld - slEarned) - overUsed;
    slUsed -= overUsed;
    slHeld -= overHeld;
  }
  const over = round3(overUsed + overHeld);
  let fromSl = '';
  if (over > 0) {
    fromSl = ` Includes ${over} day${over === 1 ? '' : 's'} of sick leave beyond the sick leave balance.`;
  }

  return [
    line(
      'VL',
      'Vacation Leave',
      accrued(input.vlBalance),
      sumCreditDays(of(approved, 'VL', 'FL')) + lateDays + overUsed,
      sumCreditDays(of(held, 'VL', 'FL')) + overHeld,
      `${earning(input.vlBalance)}. Includes forced leave${lateNote}.${fromSl}${perDay}`,
    ),
    line('SL', 'Sick Leave', slEarned, slUsed, slHeld, `${earning(input.slBalance)}. ${SL_FROM_VL}${perDay}`),
  ];
}
