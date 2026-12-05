/*
 * Leave-type checks done when leave is filed. checkEntitlement() runs now: types the person may not
 * file, the CTO hours cap and the special privilege leave year rule. checkCreditBalance() is the hook
 * where Phase 5 plugs in the leave balances (CTO, wellness, SPL and solo parent leave left).
 */
import type { Employee } from '@prisma/client';
import { leaveTypesFor, WORK_SCHEDULE_INFO, type LeaveForm } from '@leave/shared';
import { AppError } from '../../lib/errors';
import type { Ctx } from './applications.model';

function refuse(field: string, message: string): never {
  throw new AppError('VALIDATION', message, [{ path: field, message }]);
}

/**
 * Refuses leave types the person is not entitled to, CTO hours beyond the days picked, and special
 * privilege leave for another year. `maxHours` is the hours of the working days picked.
 */
export function checkEntitlement(
  ctx: Ctx,
  person: Employee,
  form: LeaveForm,
  dates: string[],
  workingDays: number,
  maxHours: number,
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

/**
 * PHASE 5 HOOK: refuse CTO, wellness, special privilege and solo parent leave beyond what is left
 * (when Settings say leave credits are tracked in the app). Until then every balance is allowed.
 */
export async function checkCreditBalance(
  _ctx: Ctx,
  _person: Employee,
  _form: LeaveForm,
  _dates: string[],
  _workingDays: number,
): Promise<void> {
  // Intentionally empty until Phase 5 (leave credits).
}
