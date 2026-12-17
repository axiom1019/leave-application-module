/*
 * Compensatory overtime credits (COC), which CTO is taken from. HR records a day's overtime and the app
 * works out the COC (1 or 1.5 per hour, 2-hour minimum, 40 hours a month, 120-hour balance; see
 * cocRules.ts), enters COC hours as they are (a beginning balance or a correction), or deducts CTO hours
 * taken outside the app (stored as negative hours), and can delete any of these to undo it. A deduction
 * never takes more than is left. A COC lapses after December 31 of the year after it is earned.
 */
import {
  COC_RULES,
  cocExpiresOn,
  cocFromOvertime,
  cocLapsedOn,
  CREDIT_RULES,
  manilaDate,
  MAX_OVERTIME_HOURS_PER_DAY,
  overtimeRate,
  type CocDto,
  type SaveCocInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { doubleSaveSince, refuseDoubleSave } from '../../lib/doubleSave';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { wasLate } from '../attendance/hrTools.service';
import { audit, type Db } from '../audit/audit.service';
import { creditsFor, loadCreditInputs, lockPerson, personOf } from './credits.data';
import { cocBalance, cocRemaining, round3, type CreditInputs } from './credits.rules';

/** A person's COC entries, newest first, with what is left of each. */
export async function listCoc(employeeId: string, db: Db = prisma): Promise<CocDto[]> {
  const person = await personOf(db, employeeId);
  const inputs = (await loadCreditInputs(db, [person])).get(person.id) as CreditInputs;
  const approvedCto = inputs.apps.filter((app) => app.leaveType === 'CTO' && app.status === 'APPROVED');
  const left = cocRemaining(inputs.coc, approvedCto);
  const today = manilaDate(Date.now());
  const entries = [...inputs.coc].sort(
    (a, b) => a.earnedOn.localeCompare(b.earnedOn) || a.entryId.localeCompare(b.entryId),
  );
  const rows = await db.cocEntry.findMany({ where: { employeeId, deletedAt: null } });
  const extra = new Map(rows.map((row) => [row.id, row]));
  return entries.reverse().map((entry): CocDto => {
    const row = extra.get(entry.entryId);
    const base = {
      entryId: entry.entryId,
      employeeId,
      earnedOn: entry.earnedOn,
      reference: entry.reference,
      overtimeHours: row === undefined || row.overtimeHours === null ? null : Number(row.overtimeHours),
      rate: row === undefined || row.rate === null ? null : Number(row.rate),
      note: row?.note ?? '',
    };
    if (entry.hours < 0) {
      return { ...base, kind: 'DEDUCTED', hours: -entry.hours, expiresOn: '', remainingHours: 0 };
    }
    const expiresOn = cocExpiresOn(entry.earnedOn);
    let remainingHours = 0;
    if (!cocLapsedOn(entry.earnedOn, today)) {
      remainingHours = round3(left.get(entry.entryId) ?? 0);
    }
    return { ...base, kind: 'EARNED', hours: entry.hours, expiresOn, remainingHours };
  });
}

/** The COC a day's overtime earns, after the caps, with the rate used. */
async function overtimeCoc(tx: Db, employeeId: string, date: string, overtimeHours: number) {
  const person = await personOf(tx, employeeId);
  const [holidays, changes] = await Promise.all([
    tx.holiday.findMany({ where: { date: dayToDate(date) } }),
    tx.scheduleChange.findMany({ where: { employeeId, deletedAt: null } }),
  ]);
  const rate = overtimeRate(
    date,
    new Set(holidays.map((holiday) => dateToDay(holiday.date))),
    person.workSchedule,
    changes.map((row) => ({ from: dateToDay(row.effectiveFrom), schedule: row.schedule })),
  );
  const inputs = (await loadCreditInputs(tx, [person])).get(person.id) as CreditInputs;
  const month = date.slice(0, 7);
  const earnedThisMonth = inputs.coc
    .filter(
      (entry) =>
        entry.overtimeHours !== null &&
        entry.overtimeHours !== undefined &&
        entry.earnedOn.slice(0, 7) === month,
    )
    .reduce((total, entry) => total + entry.hours, 0);
  const approvedCto = inputs.apps.filter((app) => app.leaveType === 'CTO' && app.status === 'APPROVED');
  const balance = cocBalance(inputs.coc, approvedCto, manilaDate(Date.now()));
  return { rate, ...cocFromOvertime(overtimeHours, rate, earnedThisMonth, balance) };
}

export async function saveCoc(actor: Actor, employeeId: string, input: SaveCocInput): Promise<CocDto[]> {
  const deduct = input.kind === 'DEDUCTED';
  await prisma.$transaction(async (tx) => {
    const person = await lockPerson(tx, employeeId);
    if (input.earnedOn > manilaDate(Date.now())) {
      const message = deduct ? 'Use the date the CTO was taken' : 'Use the date the overtime was rendered';
      throw new AppError(
        'VALIDATION',
        deduct ? 'The date is in the future.' : 'The COC date is in the future.',
        [{ path: 'earnedOn', message }],
      );
    }
    if (deduct) {
      const cto = (await creditsFor(tx, person)).lines.find((entry) => entry.code === 'CTO');
      const leftHours = round3(Math.max(0, cto?.available ?? 0) * CREDIT_RULES.hoursPerDay);
      if (input.hours > leftHours + 1e-9) {
        const message = `Only ${leftHours} hours of CTO are left to deduct.`;
        throw new AppError('VALIDATION', message, [{ path: 'hours', message }]);
      }
    }
    let hours = deduct ? -input.hours : input.hours;
    let overtime: { overtimeHours: number; rate: number; note: string } | null = null;
    if (input.kind === 'OVERTIME') {
      const sameDay = await tx.cocEntry.findMany({
        where: {
          employeeId,
          earnedOn: dayToDate(input.earnedOn),
          deletedAt: null,
          overtimeHours: { not: null },
        },
      });
      const already = sameDay.reduce((sum, entry) => sum + Number(entry.overtimeHours), 0);
      if (already + input.hours > MAX_OVERTIME_HOURS_PER_DAY) {
        const message =
          already > 0
            ? `Overtime on one day can't be more than ${MAX_OVERTIME_HOURS_PER_DAY} hours. ${already} hours are already recorded for that day.`
            : `Overtime on one day can't be more than ${MAX_OVERTIME_HOURS_PER_DAY} hours.`;
        throw new AppError('VALIDATION', message, [{ path: 'hours', message }]);
      }
      if (await wasLate(employeeId, input.earnedOn)) {
        const message = 'Late that day by the DTR: no COC or overtime (office rule).';
        throw new AppError('VALIDATION', message, [{ path: 'earnedOn', message }]);
      }
      const coc = await overtimeCoc(tx, employeeId, input.earnedOn, input.hours);
      if (coc.credited <= 0) {
        const message = coc.note || 'This overtime earns no COC.';
        throw new AppError('VALIDATION', message, [{ path: 'hours', message }]);
      }
      hours = coc.credited;
      overtime = { overtimeHours: input.hours, rate: coc.rate, note: coc.note };
    } else if (!deduct) {
      const cto = (await creditsFor(tx, person)).lines.find((entry) => entry.code === 'CTO');
      const balance = round3(Math.max(0, cto?.available ?? 0) * CREDIT_RULES.hoursPerDay);
      if (balance + input.hours > COC_RULES.balanceCapHours + 1e-9) {
        const room = round3(Math.max(0, COC_RULES.balanceCapHours - balance));
        const message = `The COC balance may not go over ${COC_RULES.balanceCapHours} hours. Only ${room} more hours fit.`;
        throw new AppError('VALIDATION', message, [{ path: 'hours', message }]);
      }
    }
    const twin = await tx.cocEntry.findFirst({
      where: {
        employeeId,
        earnedOn: dayToDate(input.earnedOn),
        hours,
        reference: input.reference,
        deletedAt: null,
        createdAt: { gte: doubleSaveSince() },
      },
    });
    if (twin !== null) {
      refuseDoubleSave(deduct ? 'deduction' : 'COC entry');
    }
    const entry = await tx.cocEntry.create({
      data: {
        employeeId,
        earnedOn: dayToDate(input.earnedOn),
        hours,
        reference: input.reference,
        overtimeHours: overtime?.overtimeHours ?? null,
        rate: overtime?.rate ?? null,
        note: overtime?.note ?? '',
        createdById: actor.employee.id,
        // Set here (not by the database) so the double-save check compares like with like.
        createdAt: new Date(),
      },
    });
    await audit(tx, actor, deduct ? 'DEDUCT_CTO' : 'ADD_COC', employeeId, {
      entryId: entry.id,
      ...input,
      ...(overtime === null ? {} : { cocHours: hours, rate: overtime.rate, note: overtime.note }),
    });
  });
  return listCoc(employeeId);
}

/** Soft delete, so the audit log and the old figures can still be traced. */
export async function deleteCoc(actor: Actor, entryId: string): Promise<CocDto[]> {
  const employeeId = await prisma.$transaction(async (tx) => {
    const entry = await tx.cocEntry.findUnique({ where: { id: entryId } });
    if (entry === null || entry.deletedAt !== null) {
      throw new AppError('NOT_FOUND', 'COC entry not found.');
    }
    await lockPerson(tx, entry.employeeId);
    const updated = await tx.cocEntry.updateMany({
      where: { id: entryId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new AppError('NOT_FOUND', 'COC entry not found.');
    }
    if (Number(entry.hours) > 0) {
      // Removing hours that filed or approved CTO already uses would leave a negative CTO balance.
      const person = await personOf(tx, entry.employeeId);
      const cto = (await creditsFor(tx, person)).lines.find((line) => line.code === 'CTO');
      if (cto !== undefined && cto.available < -1e-9) {
        const short = round3(-cto.available * CREDIT_RULES.hoursPerDay);
        throw new AppError(
          'CONFLICT',
          `These COC hours are already used by CTO that was filed or approved (${short} hours would be missing). Cancel or disapprove that CTO first, or deduct the hours instead.`,
        );
      }
    }
    await audit(tx, actor, 'DELETE_COC', entry.employeeId, {
      entryId,
      earnedOn: entry.earnedOn.toISOString().slice(0, 10),
      hours: Number(entry.hours),
      reference: entry.reference,
    });
    return entry.employeeId;
  });
  return listCoc(employeeId);
}
