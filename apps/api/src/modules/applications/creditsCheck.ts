/*
 * Leave-type checks done when leave is filed. checkEntitlement() runs now: types the person may not
 * file, the CTO hours cap and the special privilege leave year rule. checkCreditBalance(): CTO, wellness,
 * SPL and solo parent leave left. creditsPrefill(): the 7.A figures when leave credits are tracked.
 */
import type { Employee } from '@prisma/client';
import {
  COC_RULES,
  CREDIT_RULES,
  ctoAvailmentProblem,
  leaveTypesFor,
  WORK_SCHEDULE_INFO,
  type CreditsCert,
  type CreditsLeftRow,
  type LeaveForm,
  type WorkSchedule,
} from '@leave/shared';
import { AppError } from '../../lib/errors';
import { creditsFor } from '../credits/credits.data';
import type { App, Ctx } from './applications.model';

function refuse(field: string, message: string): never {
  throw new AppError('VALIDATION', message, [{ path: field, message }]);
}

/**
 * Refuses leave types the person is not entitled to, CTO hours beyond the days picked, CTO not in half
 * or whole-day blocks or over 5 days, and special privilege leave for another year. `maxHours` is the
 * hours of the working days picked; `schedules` the schedule in force on each of them.
 */
export function checkEntitlement(
  ctx: Ctx,
  person: Employee,
  form: LeaveForm,
  dates: string[],
  workingDays: number,
  maxHours: number,
  schedules: WorkSchedule[] = [],
): void {
  const code = form.leaveType;
  const allowed = leaveTypesFor(person).some((type) => type.code === code);
  if (!allowed) {
    if (person.employmentType === 'COS') {
      refuse('leaveType', 'Contract of service staff can file CTO or Wellness Leave only.');
    }
    if (code === 'SOLO') {
      refuse('leaveType', 'Solo parent leave is for staff HR has marked as solo parents.');
    }
    if (code === 'HOME') {
      refuse('leaveType', 'Home visit leave is for the Regional Director.');
    }
    refuse('leaveType', 'This leave type is not available to you.');
  }

  const hours = form.details.hours;
  if (code === 'CTO' && hours !== undefined) {
    const cap = maxHours || workingDays * WORK_SCHEDULE_INFO[person.workSchedule].hours;
    if (hours > cap) {
      const plural = workingDays === 1 ? '' : 's';
      refuse(
        'details.hours',
        `${hours} hours is more than the ${workingDays} working day${plural} you picked (${cap} hours).`,
      );
    }
  }
  if (code === 'CTO') {
    // CSC-DBM JC No. 2, s. 2004, 5.9: blocks of half or whole days, at most 5 days per availment.
    const problem = ctoAvailmentProblem(
      hours ?? workingDays * CREDIT_RULES.hoursPerDay,
      workingDays,
      schedules,
    );
    if (problem !== '') {
      refuse(workingDays > COC_RULES.maxCtoDays ? 'dates' : 'details.hours', problem);
    }
  }

  if (code === 'SPL') {
    // Special privilege leave is for the year it is filed in: filed on Dec 29 for Jan 1 to 3 is not allowed.
    const year = ctx.today.slice(0, 4);
    if (dates.some((date) => date.slice(0, 4) !== year)) {
      refuse(
        'dates',
        `Special privilege leave can only be filed for dates in ${year}, the year you file it.`,
      );
    }
  }
}

/** The leave types with an allowance kept in the app, checked whatever the leave credits mode. */
const LIMITED = ['CTO', 'WELLNESS', 'SPL', 'SOLO'];

/** The credit lines a leave type uses. Forced leave also comes off vacation leave. */
const CREDIT_LINES: Record<string, string[]> = {
  VL: ['VL'],
  FL: ['FL', 'VL'],
  SL: ['SL', 'VL'],
  SPL: ['SPL'],
  SOLO: ['SOLO'],
  WELLNESS: ['WELLNESS'],
  CTO: ['CTO'],
};

/**
 * Ace 2026-12-17: vacation, sick and forced leave can't be longer than the credits left (other
 * applications on hold count). Skipped until HR has entered the leave card balance.
 */
export async function checkLeaveCredits(
  ctx: Ctx,
  person: Employee,
  code: string,
  creditDays: number,
): Promise<void> {
  if (code !== 'VL' && code !== 'SL' && code !== 'FL') {
    return;
  }
  const credits = await creditsFor(ctx.db, person, ctx.today);
  if (code === 'SL') {
    // Sick leave beyond the SL balance is charged to vacation leave (CSC rules; Ace 2026-12-17).
    const sl = credits.lines.find((entry) => entry.code === 'SL');
    const vl = credits.lines.find((entry) => entry.code === 'VL');
    if (sl === undefined || vl === undefined || credits.asOf === '') {
      return;
    }
    const slLeft = Math.max(0, sl.available);
    const vlLeft = Math.max(0, vl.available);
    const left = slLeft + vlLeft;
    if (creditDays > left + 1e-9) {
      const held = sl.onHold + vl.onHold;
      const onHold = held > 0 ? `, after ${held} on hold in other applications` : '';
      refuse(
        'dates',
        `You have ${slLeft} day(s) of Sick Leave and ${vlLeft} day(s) of Vacation Leave left${onHold}. ` +
          `Sick leave beyond its balance comes from vacation leave, so this application can use at most ${left}. ` +
          `It needs ${creditDays}.`,
      );
    }
    return;
  }
  for (const lineCode of CREDIT_LINES[code] ?? []) {
    const line = credits.lines.find((entry) => entry.code === lineCode);
    if (line === undefined || ((lineCode === 'VL' || lineCode === 'SL') && credits.asOf === '')) {
      continue;
    }
    if (creditDays > line.available + 1e-9) {
      const left = Math.max(0, line.available);
      const onHold = line.onHold > 0 ? `, after ${line.onHold} on hold in other applications` : '';
      refuse(
        'dates',
        `You have ${left} day${left === 1 ? '' : 's'} of ${line.label} left${onHold}. This application needs ${creditDays}.`,
      );
    }
  }
}

/** What the applicant has left of each credit this application uses, for the signatories. */
export async function creditsLeft(ctx: Ctx, app: App): Promise<CreditsLeftRow[]> {
  const codes = CREDIT_LINES[app.leaveType];
  const applicant = ctx.employees.get(app.applicantId);
  if (codes === undefined || applicant === undefined) {
    return [];
  }
  // Credits as they stand without this application, so "before" is what was left for it.
  const credits = await creditsFor(ctx.db, applicant, ctx.today, app.id);
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const rows: CreditsLeftRow[] = [];
  let slShort = 0;
  for (const code of codes) {
    const line = credits.lines.find((entry) => entry.code === code);
    if (line === undefined) {
      continue;
    }
    const hours = code === 'CTO';
    const perDay = hours ? CREDIT_RULES.hoursPerDay : 1;
    const before = round(line.available * perDay);
    let need = app.creditDays;
    if (hours) {
      need = app.details.hours ?? app.workingDays * perDay;
    } else if (code === 'SPL' || code === 'SOLO' || code === 'WELLNESS') {
      need = app.workingDays;
    }
    const noRecord = (code === 'VL' || code === 'SL') && credits.asOf === '';
    if (app.leaveType === 'SL' && !noRecord) {
      // Sick leave beyond the SL balance comes out of vacation leave (CSC rules).
      if (code === 'SL') {
        slShort = round(Math.max(0, need - Math.max(0, before)));
        need -= slShort;
      } else if (slShort === 0) {
        continue;
      } else {
        need = slShort;
      }
    }
    rows.push({
      label: line.label,
      unit: hours ? 'hours' : 'days',
      before,
      thisApplication: round(need),
      after: round(before - need),
      note: noRecord ? 'HR has not entered the balance from the leave card yet.' : '',
    });
  }
  return rows;
}

/**
 * Refuses CTO, wellness, special privilege and solo parent leave beyond what is left, counting leave on
 * hold in other applications. Yearly allowances count for the year of the leave; CTO against the COC
 * not yet lapsed today (cocLapsedOn). Runs inside the filing transaction, after the person's row is locked.
 */
export async function checkCreditBalance(
  ctx: Ctx,
  person: Employee,
  form: LeaveForm,
  dates: string[],
  workingDays: number,
): Promise<void> {
  const code = form.leaveType;
  if (!LIMITED.includes(code)) {
    return;
  }
  const thisYear = ctx.today.slice(0, 4);
  const leaveYear = (dates[0] ?? ctx.today).slice(0, 4);
  let asOf = `${leaveYear}-01-01`;
  if (code === 'CTO' || leaveYear === thisYear) {
    asOf = ctx.today;
  }
  const credits = await creditsFor(ctx.db, person, asOf);
  const line = credits.lines.find((entry) => entry.code === code);
  if (line === undefined) {
    return;
  }

  const perDay = CREDIT_RULES.hoursPerDay;
  const hours = form.details.hours ?? workingDays * perDay;
  const need = code === 'CTO' ? hours / perDay : workingDays;
  if (need <= line.available + 1e-9) {
    return;
  }
  const left = Math.max(0, line.available);
  let leftText = `${left} day${left === 1 ? '' : 's'}`;
  let asked = `${workingDays}`;
  if (code === 'CTO') {
    leftText = `${Math.round(left * perDay * 100) / 100} hours`;
    asked = `${hours} hours`;
  }
  let onHold = '';
  if (line.onHold > 0) {
    onHold = `, after ${line.onHold} on hold in other applications`;
  }
  refuse(
    code === 'CTO' ? 'details.hours' : 'dates',
    `You have ${leftText} of ${line.label} left${onHold}. This application needs ${asked}.`,
  );
}

/**
 * The 7.A figures for the signer and HR when Settings say leave credits are tracked in the app:
 * VL and SL earned less leave already taken, this application's days, and the balance after it.
 * Not for COS staff, and not until HR has entered the leave card balance.
 */
export async function creditsPrefill(ctx: Ctx, app: App): Promise<CreditsCert | null> {
  if (ctx.settings.leaveCreditsMode !== 'TRACKED') {
    return null;
  }
  const applicant = ctx.employees.get(app.applicantId);
  if (applicant === undefined || applicant.employmentType === 'COS') {
    return null;
  }
  const credits = await creditsFor(ctx.db, applicant, ctx.today);
  if (credits.asOf === '') {
    return null;
  }
  const before = (code: string) => {
    const line = credits.lines.find((entry) => entry.code === code);
    return line === undefined ? 0 : line.earned - line.used;
  };
  const vl = before('VL');
  const sl = before('SL');
  // Forced leave is charged to VL; special privilege leave has its own 3-day credit.
  // Sick leave beyond the SL balance is charged to vacation leave (CSC rules).
  const lessSl = app.leaveType === 'SL' ? Math.min(app.creditDays, Math.max(0, sl)) : 0;
  let lessVl = 0;
  if (app.leaveType === 'VL' || app.leaveType === 'FL') {
    lessVl = app.creditDays;
  } else if (app.leaveType === 'SL') {
    lessVl = app.creditDays - lessSl;
  }
  const text = (value: number) => String(Math.round(value * 1000) / 1000);
  return {
    asOf: ctx.today,
    vlEarned: text(vl),
    vlLess: text(lessVl),
    vlBalance: text(vl - lessVl),
    slEarned: text(sl),
    slLess: text(lessSl),
    slBalance: text(sl - lessSl),
  };
}
