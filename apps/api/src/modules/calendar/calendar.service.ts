/*
 * The leave calendar, ported from the GAS app's leaveCalendar.ts: who is on leave on each working day
 * of a month, and which leave, like the office's "Monitoring of Leave of Absence" sheet (staff by
 * division, a column per day). Filled in from approved leave and leave still being signed or waiting
 * for HR filing; cancelled and disapproved leave is left out. HR, the administrator and the RD.
 */
import {
  formatInclusiveDates,
  leaveDays,
  leaveType,
  normalizeDates,
  STATUS_LABELS,
  weekday,
  type LeaveCalendarDto,
} from '@leave/shared';
import type { Employee } from '@prisma/client';
import { dateToDay } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { loadCtx, toApp } from '../applications/applications.model';
import { changesByPerson } from '../credits/schedules.service';

const SHOWN = ['PENDING', 'FOR_FILING', 'FORWARDED', 'APPROVED'] as const;

const sheetName = (e: Employee) =>
  `${e.lastName.toUpperCase()}, ${e.firstName}${e.middleName ? ` ${e.middleName.charAt(0)}.` : ''}`;

/** Monday to Friday of the month, holidays named. */
function monthDays(month: string, holidayNames: Map<string, string>): LeaveCalendarDto['days'] {
  const [year, monthNo] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(year, monthNo, 0)).getUTCDate();
  const days: LeaveCalendarDto['days'] = [];
  for (let d = 1; d <= last; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const day = weekday(date);
    if (day >= 1 && day <= 5) {
      days.push({ date, holiday: holidayNames.get(date) ?? '' });
    }
  }
  return days;
}

/** Divisions in their usual order: ORD first, then by code (GAS kept the sheet's order). */
function divisionRank(codes: Map<string, string>): (id: string) => string {
  return (id) => {
    const code = codes.get(id);
    if (code === undefined) {
      return '~';
    }
    return code === 'ORD' ? '!' : code;
  };
}

export async function leaveCalendar(month: string): Promise<LeaveCalendarDto> {
  const ctx = await loadCtx(prisma);
  const [holidays, changes, rows] = await Promise.all([
    prisma.holiday.findMany(),
    changesByPerson(prisma),
    prisma.application.findMany({ where: { status: { in: [...SHOWN] } }, include: { steps: true } }),
  ]);
  const days = monthDays(month, new Map(holidays.map((h) => [dateToDay(h.date), h.name])));

  const perPerson = new Map<string, LeaveCalendarDto['people'][number]['days']>();
  const applications: LeaveCalendarDto['applications'] = {};
  for (const app of rows.map(toApp)) {
    const person = ctx.employees.get(app.applicantId);
    if (person === undefined || !app.dates.some((d) => d.startsWith(month))) {
      continue;
    }
    // The working days of the leave, by the schedule in force each week (a compressed Friday is off).
    const half = new Set(normalizeDates(app.details.halfDays ?? []));
    const { workDates } = leaveDays(
      app.dates,
      ctx.holidays,
      person.workSchedule,
      changes.get(person.id) ?? [],
      [...half],
    );
    const inMonth = workDates.filter((d) => d.startsWith(month));
    if (inMonth.length === 0) {
      continue;
    }
    const list = perPerson.get(person.id) ?? [];
    for (const date of inMonth) {
      list.push({ date, applicationId: app.id, half: half.has(date) });
    }
    perPerson.set(person.id, list);
    applications[app.id] = {
      applicationId: app.id,
      leaveType: app.leaveType,
      leaveTypeLabel:
        app.leaveType === 'OTHERS' && app.leaveTypeOther
          ? app.leaveTypeOther
          : leaveType(app.leaveType).label,
      inclusiveDates: formatInclusiveDates(app.dates),
      workingDays: app.workingDays,
      status: app.status,
      statusLabel: STATUS_LABELS[app.status],
      filedOn: app.filedOn,
    };
  }

  const rank = divisionRank(new Map([...ctx.divisions.values()].map((d) => [d.id, d.code])));
  const people = [...ctx.employees.values()]
    .filter((e) => e.isActive || perPerson.has(e.id))
    .map((e) => {
      const division = ctx.divisions.get(e.divisionId);
      return {
        employeeId: e.id,
        name: sheetName(e),
        position: e.position,
        divisionId: e.divisionId,
        divisionCode: division?.code ?? '',
        divisionName: division?.name ?? 'No division',
        employmentType: e.employmentType,
        isActive: e.isActive,
        days: (perPerson.get(e.id) ?? []).sort((a, b) => a.date.localeCompare(b.date)),
      };
    })
    .sort((a, b) => rank(a.divisionId).localeCompare(rank(b.divisionId)) || a.name.localeCompare(b.name));
  return { month, days, people, applications };
}
