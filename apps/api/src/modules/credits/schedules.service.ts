/*
 * HR's weekly work schedules: from a given Monday a person works a standard or compressed week until
 * the next change. Leave dates are counted by the schedule of their own week (scheduleRules.ts).
 * Setting a week again replaces that week's earlier change; setting what is already in force is skipped.
 */
import {
  fullName,
  memoChanges,
  scheduleOn,
  type OfficeHoursDto,
  type PersonSchedule,
  type SaveOfficeHoursInput,
  type SaveWeekSchedulesInput,
  type ScheduleChange,
  type WeekScheduleRow,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';

/** Office hours memos in force (not removed), oldest first. */
export async function officeMemos(db: Db): Promise<OfficeHoursDto[]> {
  const rows = await db.officeHoursMemo.findMany({
    where: { deletedAt: null },
    orderBy: { dateFrom: 'asc' },
  });
  return rows.map((row) => ({
    id: row.id,
    dateFrom: dateToDay(row.dateFrom),
    dateTo: dateToDay(row.dateTo),
    memo: row.memo,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** The office hours memos as schedule changes that hold only on their dates (for everyone). */
export async function officeMemoChanges(db: Db): Promise<ScheduleChange[]> {
  return memoChanges((await officeMemos(db)).map((memo) => ({ ...memo, schedule: 'MEMO_8_TO_5' as const })));
}

/** One person's schedule changes, oldest first, plus the office hours memos. */
export async function scheduleChangesOf(db: Db, employeeId: string): Promise<ScheduleChange[]> {
  const [rows, memos] = await Promise.all([
    db.scheduleChange.findMany({ where: { employeeId, deletedAt: null }, orderBy: { effectiveFrom: 'asc' } }),
    officeMemoChanges(db),
  ]);
  return [...rows.map((row) => ({ from: dateToDay(row.effectiveFrom), schedule: row.schedule })), ...memos];
}

/** Schedule changes by person; a person with none still gets the office memos (get never misses them). */
class ChangesByPerson extends Map<string, ScheduleChange[]> {
  constructor(private readonly memos: ScheduleChange[]) {
    super();
  }
  override get(key: string): ScheduleChange[] | undefined {
    return super.get(key) ?? (this.memos.length > 0 ? this.memos : undefined);
  }
}

/**
 * Everyone's schedule changes plus the office hours memos. `withMemos` false gives people's own
 * changes only (the Work schedules page).
 */
export async function changesByPerson(db: Db, withMemos = true): Promise<Map<string, ScheduleChange[]>> {
  const [rows, memos] = await Promise.all([
    db.scheduleChange.findMany({ where: { deletedAt: null }, orderBy: { effectiveFrom: 'asc' } }),
    withMemos ? officeMemoChanges(db) : Promise.resolve([]),
  ]);
  const result = new ChangesByPerson(memos);
  for (const row of rows) {
    const list = result.get(row.employeeId) === memos ? [] : (result.get(row.employeeId) ?? []);
    list.push({ from: dateToDay(row.effectiveFrom), schedule: row.schedule });
    result.set(row.employeeId, list);
  }
  for (const [key, list] of result) {
    result.set(key, [...list, ...memos]);
  }
  return result;
}

/** Every active person's schedule for the week starting `week` (a Monday). */
export async function weekSchedules(week: string, db: Db = prisma): Promise<WeekScheduleRow[]> {
  const [people, divisions, changes] = await Promise.all([
    db.employee.findMany({ where: { isActive: true } }),
    db.division.findMany(),
    changesByPerson(db, false),
  ]);
  const divisionNames = new Map(divisions.map((division) => [division.id, division.name]));
  const divisionCodes = new Map(divisions.map((division) => [division.id, division.code]));
  const rows = people.map((person) => {
    const list = changes.get(person.id) ?? [];
    return {
      employeeId: person.id,
      employeeName: fullName(person),
      divisionName: divisionNames.get(person.divisionId) ?? '',
      divisionCode: divisionCodes.get(person.divisionId) ?? '',
      usual: person.workSchedule,
      schedule: scheduleOn(person.workSchedule, list, week) as PersonSchedule,
      setThisWeek: list.some((change) => change.from === week),
    };
  });
  return rows.sort(
    (a, b) => a.divisionName.localeCompare(b.divisionName) || a.employeeName.localeCompare(b.employeeName),
  );
}

export async function saveWeekSchedules(
  actor: Actor,
  input: SaveWeekSchedulesInput,
): Promise<WeekScheduleRow[]> {
  await prisma.$transaction(async (tx) => {
    // Lock everyone being changed (in a fixed order, so two saves at once can't deadlock).
    const ids = [...new Set(input.changes.map((change) => change.employeeId))].sort();
    for (const employeeId of ids) {
      await tx.$queryRaw`SELECT id FROM employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
    }
    const people = new Map(
      (await tx.employee.findMany({ where: { id: { in: ids } } })).map((person) => [person.id, person]),
    );
    const all = await changesByPerson(tx, false);
    const week = dayToDate(input.week);

    for (const change of input.changes) {
      const person = people.get(change.employeeId);
      if (person === undefined) {
        throw new AppError('NOT_FOUND', 'Employee not found.');
      }
      const now = scheduleOn(person.workSchedule, all.get(person.id) ?? [], input.week);
      if (now === change.schedule) {
        continue;
      }
      await tx.scheduleChange.updateMany({
        where: { employeeId: person.id, effectiveFrom: week, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      await tx.scheduleChange.create({
        data: {
          employeeId: person.id,
          effectiveFrom: week,
          schedule: change.schedule,
          createdById: actor.employee.id,
        },
      });
      await audit(tx, actor, 'SET_SCHEDULE', person.id, { week: input.week, schedule: change.schedule });
    }
  });
  return weekSchedules(input.week);
}

// ---------------------------------------------------------------- office hours memos

export async function saveOfficeHours(actor: Actor, input: SaveOfficeHoursInput): Promise<OfficeHoursDto[]> {
  await prisma.$transaction(async (tx) => {
    // One memo save at a time, so two overlapping memos can't both pass the check.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('office_hours_memos'))`;
    const overlap = (await officeMemos(tx)).find(
      (memo) => memo.dateFrom <= input.dateTo && memo.dateTo >= input.dateFrom,
    );
    if (overlap !== undefined) {
      throw new AppError(
        'CONFLICT',
        `These dates overlap the memo "${overlap.memo}" (${overlap.dateFrom} to ${overlap.dateTo}). Remove it first.`,
      );
    }
    const row = await tx.officeHoursMemo.create({
      data: {
        dateFrom: dayToDate(input.dateFrom),
        dateTo: dayToDate(input.dateTo),
        memo: input.memo,
        createdById: actor.employee.id,
      },
    });
    await audit(tx, actor, 'ADD_OFFICE_HOURS', row.id, input);
  });
  return officeMemos(prisma);
}

export async function removeOfficeHours(actor: Actor, id: string): Promise<OfficeHoursDto[]> {
  await prisma.$transaction(async (tx) => {
    const row = await tx.officeHoursMemo.findUnique({ where: { id } });
    if (row === null || row.deletedAt !== null) {
      throw new AppError('NOT_FOUND', 'Memo not found.');
    }
    await tx.officeHoursMemo.update({ where: { id }, data: { deletedAt: new Date() } });
    await audit(tx, actor, 'REMOVE_OFFICE_HOURS', id, {
      dateFrom: dateToDay(row.dateFrom),
      dateTo: dateToDay(row.dateTo),
      memo: row.memo,
    });
  });
  return officeMemos(prisma);
}
