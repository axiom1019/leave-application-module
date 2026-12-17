/*
 * HR's attendance tools: correct a day's punches by hand (a missed punch, with a reason), the month's
 * summary for everyone, and sending the month's late and undertime to leave credits (the Tardiness
 * table that VL is deducted from). Also the office rule that a late day earns no COC or overtime.
 */
import {
  dayTimesProblem,
  manilaDate,
  type AttendanceSummaryRow,
  type CorrectDayInput,
  type SendTardinessResult,
  PUNCH_FIELDS,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';
import { monthDtr } from './dtr.service';

/** Tardiness rows the DTR sends start with this, so sending again replaces them (HR's own rows stay). */
export const FROM_DTR = 'From DTR';

const orNull = (time: string) => (time === '' ? null : time);

export async function correctDay(
  actor: Actor,
  employeeId: string,
  date: string,
  input: CorrectDayInput,
): Promise<void> {
  const person = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  if (date > manilaDate(Date.now())) {
    throw new AppError('VALIDATION', 'That day has not come yet.');
  }
  const badTimes = dayTimesProblem({
    amIn: input.amIn ?? '',
    amOut: input.amOut ?? '',
    pmIn: input.pmIn ?? '',
    pmOut: input.pmOut ?? '',
  });
  if (badTimes !== null) {
    throw new AppError('VALIDATION', badTimes);
  }
  const punches = {
    amIn: orNull(input.amIn),
    amOut: orNull(input.amOut),
    pmIn: orNull(input.pmIn),
    pmOut: orNull(input.pmOut),
  };
  await prisma.$transaction(async (tx) => {
    const key = { employeeId_date: { employeeId, date: dayToDate(date) } };
    const before = await tx.attendanceDay.findUnique({ where: key });
    // A time counts as altered once HR changes it from what the device gave; it stays altered after.
    const changed = PUNCH_FIELDS.filter((f) => punches[f] !== (before?.[f] ?? null));
    const correctedFields = PUNCH_FIELDS.filter(
      (f) => changed.includes(f) || before?.correctedFields.includes(f),
    );
    const correction = {
      ...punches,
      correctedFields,
      correctedById: actor.employee.id,
      correctionReason: input.reason,
      correctedAt: new Date(),
    };
    await tx.attendanceDay.upsert({
      where: key,
      create: { employeeId, date: dayToDate(date), ...correction },
      update: correction,
    });
    await audit(tx, actor, 'CORRECT_PUNCHES', employeeId, {
      date,
      reason: input.reason,
      before:
        before === null
          ? null
          : { amIn: before.amIn, amOut: before.amOut, pmIn: before.pmIn, pmOut: before.pmOut },
      after: punches,
    });
  });
}

/** Every active person's month, in name order. */
export async function attendanceSummary(month: string): Promise<AttendanceSummaryRow[]> {
  const people = await prisma.employee.findMany({
    where: { isActive: true },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  });
  const sent = await prisma.tardiness.findMany({
    where: { month: dayToDate(`${month}-01`), deletedAt: null, remarks: { startsWith: FROM_DTR } },
  });
  const sentBy = new Map(sent.map((row) => [row.employeeId, row.minutes]));
  const rows: AttendanceSummaryRow[] = [];
  for (const person of people) {
    const dtr = await monthDtr(person.id, month);
    rows.push({
      employeeId: person.id,
      name: `${person.lastName}, ${person.firstName}`,
      divisionName: dtr.divisionName,
      divisionCode: dtr.divisionCode,
      employmentType: person.employmentType,
      linked: !dtr.notLinked,
      lateMinutes: dtr.totals.lateMinutes,
      undertimeMinutes: dtr.totals.undertimeMinutes,
      lateDays: dtr.totals.lateDays,
      absentDays: dtr.totals.absentDays,
      missingPunchDays: dtr.totals.missingPunchDays,
      leaveDays: dtr.totals.leaveDays,
      sentMinutes: sentBy.get(person.id) ?? null,
    });
  }
  return rows;
}

/**
 * Records each regular person's late + undertime for the month in Tardiness (deducted from VL), as one
 * "From DTR" row. Sending the same month again replaces that row, so corrections made since are
 * counted once. COS staff have no VL and are skipped, as are people not linked to the device.
 */
export async function sendTardiness(actor: Actor, month: string): Promise<SendTardinessResult> {
  if (month > manilaDate(Date.now()).slice(0, 7)) {
    throw new AppError('VALIDATION', 'That month has not come yet.', [
      { path: 'month', message: 'Choose this month or an earlier one' },
    ]);
  }
  const rows = await attendanceSummary(month);
  let sent = 0;
  await prisma.$transaction(async (tx) => {
    await tx.tardiness.updateMany({
      where: { month: dayToDate(`${month}-01`), deletedAt: null, remarks: { startsWith: FROM_DTR } },
      data: { deletedAt: new Date() },
    });
    for (const row of rows) {
      const minutes = row.lateMinutes + row.undertimeMinutes;
      if (row.employmentType === 'COS' || !row.linked || minutes === 0) {
        continue;
      }
      await tx.tardiness.create({
        data: {
          employeeId: row.employeeId,
          month: dayToDate(`${month}-01`),
          minutes,
          remarks: `${FROM_DTR}: late ${row.lateMinutes} min, undertime ${row.undertimeMinutes} min`,
          createdById: actor.employee.id,
        },
      });
      sent += 1;
    }
    await audit(tx, actor, 'SEND_DTR_TARDINESS', month, { month, people: sent });
  });
  return { sent, skipped: rows.length - sent };
}

/** True if the person was late on that day by the DTR (office rule: no COC or overtime then). */
export async function wasLate(employeeId: string, date: string): Promise<boolean> {
  const dtr = await monthDtr(employeeId, date.slice(0, 7));
  return dtr.days.find((d) => d.date === date)?.late ?? false;
}
