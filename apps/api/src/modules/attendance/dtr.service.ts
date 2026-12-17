/*
 * A person's Daily Time Record for one month: every calendar day with its punches, the schedule in
 * force that day, holidays, and the late and undertime minutes (dtrRules in @leave/shared).
 */
import {
  dateRange,
  dtrDay,
  halfDayLeavePart,
  leaveType,
  fullName,
  isWorkday,
  scheduleOn,
  weekday,
  type DtrDayDto,
  type DtrDto,
  type DtrLeave,
  type ScheduleChange,
  PUNCH_FIELDS,
  halfLabel,
  printsByQuincena,
  type DtrHalf,
} from '@leave/shared';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { renderDtr } from '../printout/dtrForm';
import { toMarkDto } from './travel.service';
import { htmlToPdf } from '../printout/pdf.service';
import { holidaysInForce } from '../holidays/holidays.service';

/** '2026-11' → every date of November 2026. */
export function monthDates(month: string): string[] {
  const [year, mon] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return dateRange(`${month}-01`, `${month}-${String(last).padStart(2, '0')}`);
}

export async function monthDtr(employeeId: string, month: string): Promise<DtrDto> {
  const person = await prisma.employee.findUnique({ where: { id: employeeId }, include: { division: true } });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  const dates = monthDates(month);
  const from = dayToDate(dates[0] as string);
  const to = dayToDate(dates[dates.length - 1] as string);
  const [punches, holidays, changeRows, markRows] = await Promise.all([
    prisma.attendanceDay.findMany({
      where: { employeeId, date: { gte: from, lte: to } },
      include: { correctedBy: true },
    }),
    holidaysInForce(prisma, dates[dates.length - 1]),
    prisma.scheduleChange.findMany({
      where: { employeeId, deletedAt: null },
      orderBy: { effectiveFrom: 'asc' },
    }),
    prisma.travelMark.findMany({
      where: { employeeId, deletedAt: null, dateFrom: { lte: to }, dateTo: { gte: from } },
      orderBy: [{ dateFrom: 'asc' }, { createdAt: 'asc' }],
      include: { createdBy: true },
    }),
  ]);
  const marks = markRows.map(toMarkDto);
  const byDate = new Map(punches.map((d) => [dateToDay(d.date), d]));
  const holidayNames = holidays;
  const changes: ScheduleChange[] = changeRows.map((c) => ({
    from: dateToDay(c.effectiveFrom),
    schedule: c.schedule,
  }));

  const leaveByDate = await leaveOnDates(employeeId, dates);

  const days: DtrDayDto[] = dates.map((date) => {
    const schedule = scheduleOn(person.workSchedule, changes, date);
    const punch = byDate.get(date) ?? null;
    const onDay = marks.filter((m) => m.dateFrom <= date && date <= m.dateTo);
    const leave = (leaveByDate.get(date) ?? []).map((l) =>
      l.half ? { ...l.leave, part: halfDayLeavePart(punch) } : { ...l.leave, part: 'WHOLE_DAY' as const },
    );
    const approved = leave.filter((l) => l.approved);
    const leaveAm = approved.some((l) => l.part !== 'PM');
    const leavePm = approved.some((l) => l.part !== 'AM');
    const travelAm = onDay.some((m) => m.part !== 'PM');
    const travelPm = onDay.some((m) => m.part !== 'AM');
    const excused = {
      am: leaveAm || travelAm,
      pm: leavePm || travelPm,
      // Whole-day leave reads "On leave"; travel only when no leave covers the day.
      by:
        leaveAm && leavePm
          ? ('LEAVE' as const)
          : travelAm && travelPm
            ? ('TRAVEL' as const)
            : ('LEAVE' as const),
    };
    const result = dtrDay(
      punch,
      schedule,
      isWorkday(person.workSchedule, changes, date),
      holidayNames.has(date),
      excused,
    );
    return {
      date,
      weekday: weekday(date),
      schedule,
      holidayName: holidayNames.get(date) ?? '',
      amIn: punch?.amIn ?? '',
      amOut: punch?.amOut ?? '',
      pmIn: punch?.pmIn ?? '',
      pmOut: punch?.pmOut ?? '',
      ...result,
      marks: onDay.map((m) => ({ kind: m.kind, number: m.number, part: m.part })),
      leave,
      correction: punch?.correctedBy
        ? { by: fullName(punch.correctedBy), reason: punch.correctionReason }
        : null,
      correctedTimes: PUNCH_FIELDS.filter((f) => punch?.correctedFields.includes(f)),
    };
  });

  const sum = (pick: (d: DtrDayDto) => number) => days.reduce((n, d) => n + pick(d), 0);
  return {
    employeeId: person.id,
    name: fullName(person),
    position: person.position,
    divisionName: person.division.name,
    divisionCode: person.division.code,
    month,
    days,
    totals: {
      lateMinutes: sum((d) => d.lateMinutes),
      undertimeMinutes: sum((d) => d.undertimeMinutes),
      absentDays: sum((d) => (d.status === 'ABSENT' ? 1 : d.status === 'HALF_ABSENT' ? 0.5 : 0)),
      lateDays: sum((d) => (d.late ? 1 : 0)),
      missingPunchDays: sum((d) => (d.status === 'INCOMPLETE' ? 1 : 0)),
      leaveDays: sum((d) =>
        d.status === 'LEAVE' ? 1 : d.leave.some((l) => l.approved && l.part !== 'WHOLE_DAY') ? 0.5 : 0,
      ),
    },
    employmentType: person.employmentType,
    notLinked: person.biometricId === null,
    marks,
  };
}

/** Signed (or approved) leave counts on the DTR; leave still being signed is only shown. */
const COUNTED = new Set(['FOR_FILING', 'APPROVED']);

/**
 * The person's leave on these dates (not cancelled or disapproved): the working days of each
 * application, with half days marked, as the leave calendar works them out.
 */
async function leaveOnDates(
  employeeId: string,
  dates: string[],
): Promise<Map<string, { leave: Omit<DtrLeave, 'part'>; half: boolean }[]>> {
  const rows = await prisma.application.findMany({
    where: {
      applicantId: employeeId,
      status: { in: ['PENDING', 'FOR_FILING', 'FORWARDED', 'APPROVED'] },
      dates: { hasSome: dates.map(dayToDate) },
    },
  });
  const result = new Map<string, { leave: Omit<DtrLeave, 'part'>; half: boolean }[]>();
  for (const row of rows) {
    const halfDays = new Set(((row.details as { halfDays?: string[] }).halfDays ?? []).map(String));
    const label =
      row.leaveType === 'OTHERS' && row.leaveTypeOther ? row.leaveTypeOther : leaveType(row.leaveType).label;
    for (const date of row.dates.map(dateToDay)) {
      if (!dates.includes(date)) {
        continue;
      }
      const list = result.get(date) ?? [];
      list.push({
        leave: { applicationId: row.id, code: row.leaveType, label, approved: COUNTED.has(row.status) },
        half: halfDays.has(date),
      });
      result.set(date, list);
    }
  }
  return result;
}

/**
 * The printable CS Form 48, verified by the Regional Director: the whole month for regular staff, the
 * chosen quincena (default 1-15) for everyone else.
 */
export async function dtrForm(
  employeeId: string,
  month: string,
  half?: DtrHalf,
): Promise<{ html: string; fileName: string }> {
  const [dtr, rd] = await Promise.all([
    monthDtr(employeeId, month),
    prisma.employee.findFirst({
      where: { isActive: true, roles: { has: 'REGIONAL_DIRECTOR' } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  const period = printsByQuincena(dtr.employmentType) ? (half ?? 'FIRST') : undefined;
  const html = renderDtr({ dtr, inCharge: rd === null ? '' : fullName(rd), half: period });
  const name = dtr.name.replace(/[^A-Za-z0-9 .-]/g, '').trim();
  const label = period ? ` ${halfLabel(month, period)}` : '';
  return { html, fileName: `DTR ${month}${label} ${name}.pdf` };
}

export async function dtrPdf(
  employeeId: string,
  month: string,
  half?: DtrHalf,
): Promise<{ bytes: Buffer; fileName: string }> {
  const form = await dtrForm(employeeId, month, half);
  return { bytes: await htmlToPdf(form.html), fileName: form.fileName };
}
