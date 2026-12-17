/*
 * Holidays: the Philippine holidays that come back every year (packages/shared/src/holidays.ts) plus
 * the ones HR enters (announced each year, local, one-off). A leave day on a holiday is not counted as
 * a working day. A yearly holiday is never deleted: HR turns it off for one year (a row with
 * removed = true) and back on. Saving a date that already exists renames it; every change is logged.
 */
import {
  allHolidays,
  holidayMap,
  manilaDate,
  yearlyHolidays,
  type HolidayDto,
  type HolidayRow,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';

async function holidayRows(db: Db): Promise<HolidayRow[]> {
  const rows = await db.holiday.findMany({ orderBy: { date: 'asc' } });
  return rows.map((row) => ({ date: dateToDay(row.date), name: row.name, removed: row.removed }));
}

/** Holidays in force, date → name. `upTo` (a date) makes sure the yearly list reaches that year. */
export async function holidaysInForce(db: Db, upTo?: string): Promise<Map<string, string>> {
  const today = manilaDate(Date.now());
  return holidayMap(await holidayRows(db), upTo && upTo > today ? upTo : today);
}

/** Every holiday, with the yearly ones HR turned off for a year. */
export async function listHolidays(): Promise<HolidayDto[]> {
  return allHolidays(await holidayRows(prisma), manilaDate(Date.now()));
}

/** Holidays in force only (for the leave form and calendars). */
export async function holidaysForBootstrap(): Promise<HolidayDto[]> {
  return (await listHolidays()).filter((h) => !h.removed);
}

/** Adds a holiday, renames one, or turns a yearly holiday back on with a name. */
export async function saveHoliday(actor: Actor, date: string, name: string): Promise<HolidayDto[]> {
  await prisma.$transaction(async (tx) => {
    await tx.holiday.upsert({
      where: { date: dayToDate(date) },
      update: { name, removed: false },
      create: { date: dayToDate(date), name },
    });
    await audit(tx, actor, 'SAVE_HOLIDAY', date, { name });
  });
  return listHolidays();
}

/**
 * Removes a holiday HR added. A yearly holiday is turned off for that year instead (e.g. moved by
 * proclamation); calling this again on a turned-off yearly holiday turns it back on.
 */
export async function deleteHoliday(actor: Actor, date: string): Promise<HolidayDto[]> {
  await prisma.$transaction(async (tx) => {
    const where = { date: dayToDate(date) };
    const yearly = yearlyHolidays(Number(date.slice(0, 4))).find((h) => h.date === date);
    const row = await tx.holiday.findUnique({ where });
    if (!yearly) {
      await tx.holiday.deleteMany({ where });
      await audit(tx, actor, 'DELETE_HOLIDAY', date);
    } else if (row?.removed) {
      await tx.holiday.deleteMany({ where });
      await audit(tx, actor, 'RESTORE_HOLIDAY', date, { name: yearly.name });
    } else {
      await tx.holiday.upsert({
        where,
        update: { name: yearly.name, removed: true },
        create: { ...where, name: yearly.name, removed: true },
      });
      await audit(tx, actor, 'TURN_OFF_HOLIDAY', date, { name: yearly.name });
    }
  });
  return listHolidays();
}
