/*
 * Filing a leave application (CSC Form No. 6). Items 1–5 are copied from the employee record; the
 * working days skip weekends, holidays and days off; the number comes from ApplicationCounter; and the
 * browser's idempotency key makes a retried "File leave" return the same application.
 */
import { Prisma, type Employee } from '@prisma/client';
import {
  fullName,
  leaveDays,
  leaveType,
  normalizeDates,
  scheduleOn,
  type ApplicationDetail,
  type FileLeaveInput,
  type LeaveDetails,
  type LeaveForm,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';
import { notifyApplicant, notifySigners, Outbox } from '../notify/notify.service';
import { loadApp, loadCtx, sectionToDb, type Ctx } from './applications.model';
import { detail } from './applications.dto';
import { checkCreditBalance, checkEntitlement, checkLeaveCredits } from './creditsCheck';
import { eligibleSigners, flowFor, waitingFor } from './signers';

/** Which 6.B details each kind of leave keeps; anything else the browser sent is dropped. */
const KEEP: Record<string, (keyof LeaveDetails)[]> = {
  LOCATION: ['location', 'locationText', 'halfDays'],
  SICK: ['sick', 'illness', 'halfDays'],
  ILLNESS: ['illness', 'halfDays'],
  STUDY: ['study', 'halfDays'],
  OTHER: ['otherPurpose', 'halfDays'],
  PURPOSE: ['purpose', 'halfDays'],
  HOURS: ['hours', 'halfDays'],
  NONE: ['halfDays'],
};

function keepDetails(form: LeaveForm): LeaveDetails {
  const keep = KEEP[leaveType(form.leaveType).details] ?? ['halfDays'];
  const details: Record<string, unknown> = {};
  for (const key of keep) {
    if (form.details[key] !== undefined) {
      details[key] = form.details[key];
    }
  }
  return details as LeaveDetails;
}

/** Why this person can't file online right now, or '' when they can. */
export function filingBlock(ctx: Ctx, person: Employee): string {
  if (!ctx.divisions.get(person.divisionId)?.isActive) {
    return 'Your division is not set. Ask HR to update your record.';
  }
  const pilot = ctx.settings.pilotDivisionIds;
  if (pilot.length > 0 && !pilot.includes(person.divisionId)) {
    return 'Online filing is open only to the pilot division for now. Please file on paper.';
  }
  return '';
}

/** The next LA-YYYY-NNNN. The counter row stays locked until the transaction ends. */
async function nextNumber(tx: Db, year: string): Promise<string> {
  const rows = await tx.$queryRaw<{ last_value: number }[]>`
    INSERT INTO application_counters (year, last_value, updated_at) VALUES (${Number(year)}, 1, now())
    ON CONFLICT (year) DO UPDATE SET last_value = application_counters.last_value + 1, updated_at = now()
    RETURNING last_value`;
  const value = rows[0]?.last_value ?? 1;
  return `LA-${year}-${String(value).padStart(4, '0')}`;
}

async function scheduleChangesOf(tx: Db, employeeId: string) {
  const rows = await tx.scheduleChange.findMany({
    where: { employeeId, deletedAt: null },
    orderBy: { effectiveFrom: 'asc' },
  });
  return rows.map((row) => ({ from: dateToDay(row.effectiveFrom), schedule: row.schedule }));
}

/** An earlier filing with the same key by the same person, shown again instead of filing twice. */
async function replayOf(tx: Db, actor: Actor, key: string): Promise<ApplicationDetail | null> {
  const earlier = await tx.application.findUnique({ where: { idempotencyKey: key } });
  if (earlier === null) {
    return null;
  }
  if (earlier.applicantId !== actor.employee.id) {
    throw new AppError('CONFLICT', 'This request was already used. Reload the page and try again.');
  }
  const ctx = await loadCtx(tx);
  const sigs = new Map();
  return await detail(ctx, actor.employee, await loadApp(tx, earlier.id), sigs);
}

export async function fileLeave(actor: Actor, input: FileLeaveInput): Promise<ApplicationDetail> {
  const outbox = new Outbox();
  let result: ApplicationDetail;
  try {
    result = await prisma.$transaction(async (tx) => {
      // One filing at a time per person, so two at once can't both pass the overlap check.
      await tx.$queryRaw`SELECT id FROM employees WHERE id = ${actor.employee.id}::uuid FOR UPDATE`;
      const replay = await replayOf(tx, actor, input.idempotencyKey);
      if (replay !== null) {
        return replay;
      }
      return await fileNew(tx, actor, input, outbox);
    });
  } catch (error) {
    // Two identical requests at the very same moment: the second hits the unique key; show the first.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const replay = await replayOf(prisma, actor, input.idempotencyKey);
      if (replay !== null) {
        return replay;
      }
    }
    throw error;
  }
  await outbox.send();
  return result;
}

async function fileNew(
  tx: Db,
  actor: Actor,
  input: FileLeaveInput,
  outbox: Outbox,
): Promise<ApplicationDetail> {
  const ctx = await loadCtx(tx);
  const me = ctx.employees.get(actor.employee.id) ?? actor.employee;
  const form = input.form;

  const block = filingBlock(ctx, me);
  if (block !== '') {
    throw new AppError('FORBIDDEN', block);
  }

  // Each date counts by the work schedule in force that week (skeletal or compressed).
  const dates = normalizeDates(form.dates);
  // Ace 2026-12-17: only sick leave may be filed for days that have passed.
  if (form.leaveType !== 'SL' && dates.some((date) => date < ctx.today)) {
    const message = 'Only sick leave can be filed for days that have passed. Pick dates from today on.';
    throw new AppError('VALIDATION', message, [{ path: 'dates', message }]);
  }
  const halfDays = normalizeDates(form.details.halfDays ?? []);
  const changes = await scheduleChangesOf(tx, me.id);
  const days = leaveDays(dates, ctx.holidays, me.workSchedule, changes, halfDays);
  if (halfDays.some((date) => !days.workDates.includes(date))) {
    throw new AppError('VALIDATION', 'A half day must be one of your working days in the dates picked.', [
      { path: 'details.halfDays', message: 'Pick half days among your working days' },
    ]);
  }
  if (days.workingDays === 0 && form.leaveType !== 'ML') {
    throw new AppError('VALIDATION', 'The dates you picked are all days off or holidays.', [
      { path: 'dates', message: 'Pick at least one working day' },
    ]);
  }

  const clash = await tx.application.findFirst({
    where: {
      applicantId: me.id,
      status: { notIn: ['CANCELLED', 'DISAPPROVED'] },
      dates: { hasSome: dates.map(dayToDate) },
    },
    orderBy: { id: 'asc' },
  });
  if (clash !== null) {
    throw new AppError(
      'CONFLICT',
      `You already have leave application ${clash.id} covering some of these dates.`,
      [{ path: 'dates', message: 'Overlaps another application' }],
    );
  }

  const schedules = days.workDates.map((date) => scheduleOn(me.workSchedule, changes, date));
  checkEntitlement(ctx, me, form, dates, days.workingDays, days.hours, schedules);
  await checkCreditBalance(ctx, me, form, dates, days.workingDays);
  await checkLeaveCredits(ctx, me, form.leaveType, days.creditDays);

  const id = await nextNumber(tx, ctx.today.slice(0, 4));
  const flow = flowFor(ctx, me, form.leaveType);
  await tx.application.create({
    data: {
      id,
      applicantId: me.id,
      filedOn: dayToDate(ctx.today),
      office: ctx.divisions.get(me.divisionId)?.name ?? '',
      divisionId: me.divisionId,
      lastName: me.lastName,
      firstName: me.firstName,
      middleName: me.middleName,
      position: me.position,
      salary: me.salary,
      leaveType: form.leaveType,
      leaveTypeOther: form.leaveType === 'OTHERS' ? (form.leaveTypeOther ?? '') : '',
      details: keepDetails(form) as Prisma.InputJsonObject,
      dates: dates.map(dayToDate),
      workingDays: days.workingDays,
      creditDays: days.creditDays,
      commutationRequested: form.commutation === 'REQUESTED',
      idempotencyKey: input.idempotencyKey,
      steps: {
        create: flow.map((step, stepIndex) => ({
          stepIndex,
          signatory: step.signatory,
          section: sectionToDb(step.section),
        })),
      },
    },
  });
  await audit(tx, actor, 'FILE_LEAVE', id, {
    leaveType: form.leaveType,
    dates,
    workingDays: days.workingDays,
  });

  const app = await loadApp(tx, id);
  const first = app.flow[0];
  if (first !== undefined) {
    const signers = eligibleSigners(ctx, app, first).map((entry) => entry.employee);
    notifySigners(outbox, app, signers, fullName(app));
  }
  notifyApplicant(outbox, app, me, waitingFor(ctx, app));
  return await detail(ctx, actor.employee, app, new Map());
}
