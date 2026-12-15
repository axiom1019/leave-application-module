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
  const lessVl = app.leaveType === 'VL' || app.leaveType === 'FL' ? app.creditDays : 0;
  const lessSl = app.leaveType === 'SL' ? app.creditDays : 0;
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
