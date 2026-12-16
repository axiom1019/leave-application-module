/*
 * Late and undertime: HR records a month's total minutes for a person, and it comes off their VL at
 * hours / 8 + minutes / 480 (CSC MC No. 16, s. 2010). COS staff have no VL, so none is recorded for them.
 * Months on or before the leave card date are already in that balance and are not taken again.
 */
import { manilaDate, type SaveTardinessInput, type TardinessDto } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { doubleSaveSince, refuseDoubleSave } from '../../lib/doubleSave';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';
import { lockPerson, personOf } from './credits.data';
import { tardinessDays } from './credits.rules';

/** Newest month first. */
export async function listTardiness(employeeId: string): Promise<TardinessDto[]> {
  await personOf(prisma, employeeId);
  const rows = await prisma.tardiness.findMany({
    where: { employeeId, deletedAt: null },
    orderBy: [{ month: 'desc' }, { createdAt: 'asc' }],
  });
  return rows.map((row) => ({
    entryId: row.id,
    employeeId,
    month: dateToDay(row.month).slice(0, 7),
    minutes: row.minutes,
    remarks: row.remarks,
    days: tardinessDays(row.minutes),
  }));
}

export async function saveTardiness(
  actor: Actor,
  employeeId: string,
  input: SaveTardinessInput,
): Promise<TardinessDto[]> {
  await prisma.$transaction(async (tx) => {
    const person = await lockPerson(tx, employeeId);
    if (person.employmentType === 'COS') {
      throw new AppError(
        'VALIDATION',
        'Late and undertime are deducted from VL, which COS staff do not have.',
      );
    }
    if (input.month > manilaDate(Date.now()).slice(0, 7)) {
      throw new AppError('VALIDATION', 'That month has not come yet.', [
        { path: 'month', message: 'Choose this month or an earlier one' },
      ]);
    }
    const twin = await tx.tardiness.findFirst({
      where: {
        employeeId,
        month: dayToDate(`${input.month}-01`),
        minutes: input.minutes,
        deletedAt: null,
        createdAt: { gte: doubleSaveSince() },
      },
    });
    if (twin !== null) {
      refuseDoubleSave('late and undertime entry');
    }
    const entry = await tx.tardiness.create({
      data: {
        employeeId,
        month: dayToDate(`${input.month}-01`),
        minutes: input.minutes,
        remarks: input.remarks ?? '',
        createdById: actor.employee.id,
        // Set here (not by the database) so the double-save check compares like with like.
        createdAt: new Date(),
      },
    });
    await audit(tx, actor, 'ADD_TARDINESS', employeeId, {
      entryId: entry.id,
      ...input,
      days: tardinessDays(input.minutes),
    });
  });
  return listTardiness(employeeId);
}

export async function deleteTardiness(actor: Actor, entryId: string): Promise<TardinessDto[]> {
  const employeeId = await prisma.$transaction(async (tx) => {
    const entry = await tx.tardiness.findUnique({ where: { id: entryId } });
    if (entry === null || entry.deletedAt !== null) {
      throw new AppError('NOT_FOUND', 'Entry not found.');
    }
    await lockPerson(tx, entry.employeeId);
    const updated = await tx.tardiness.updateMany({
      where: { id: entryId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new AppError('NOT_FOUND', 'Entry not found.');
    }
    await audit(tx, actor, 'DELETE_TARDINESS', entry.employeeId, {
      entryId,
      month: dateToDay(entry.month).slice(0, 7),
      minutes: entry.minutes,
    });
    return entry.employeeId;
  });
  return listTardiness(employeeId);
}
