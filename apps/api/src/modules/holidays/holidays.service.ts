/*
 * Holidays HR enters. A leave day on a holiday is not counted as a working day.
 * Saving a date that already exists renames it; every save and delete is logged.
 */
import type { HolidayDto } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';

export async function listHolidays(): Promise<HolidayDto[]> {
  const rows = await prisma.holiday.findMany({ orderBy: { date: 'asc' } });
  return rows.map((row) => ({ date: dateToDay(row.date), name: row.name }));
}

export async function saveHoliday(actor: Actor, date: string, name: string): Promise<HolidayDto[]> {
  await prisma.$transaction(async (tx) => {
    await tx.holiday.upsert({
      where: { date: dayToDate(date) },
      update: { name },
      create: { date: dayToDate(date), name },
    });
    await audit(tx, actor, 'SAVE_HOLIDAY', date, { name });
  });
  return listHolidays();
}

export async function deleteHoliday(actor: Actor, date: string): Promise<HolidayDto[]> {
  await prisma.$transaction(async (tx) => {
    await tx.holiday.deleteMany({ where: { date: dayToDate(date) } });
    await audit(tx, actor, 'DELETE_HOLIDAY', date);
  });
  return listHolidays();
}
