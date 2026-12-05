/*
 * Work schedules over time, and how many days a leave takes under them. A person's schedule can
 * change from one week to the next (skeletal this week, compressed the next). HR records each change
 * with the Monday it starts; until a change, the person's usual schedule applies. Each leave date is
 * counted by the schedule in force on that date. Ported from the GAS app's shared/schedule.ts.
 */
import { WORK_SCHEDULE_INFO, creditPerDay, type WorkSchedule } from './constants';
import { normalizeDates, weekday } from './dates';

export interface ScheduleChange {
  /** Monday the schedule starts. */
  from: string;
  schedule: WorkSchedule;
}

/** The schedule in force on `date`: the latest change that started on or before it, else the usual one. */
export function scheduleOn(
  usual: WorkSchedule,
  changes: readonly ScheduleChange[],
  date: string,
): WorkSchedule {
  let schedule = usual;
  let latestStart = '';
  for (const change of changes) {
    const startedByThen = change.from <= date;
    const isLatestSoFar = change.from >= latestStart;
    if (startedByThen && isLatestSoFar) {
      schedule = change.schedule;
      latestStart = change.from;
    }
  }
  return schedule;
}

/** Monday of the week `date` falls in. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return day.toISOString().slice(0, 10);
}

export function isWorkday(usual: WorkSchedule, changes: readonly ScheduleChange[], date: string): boolean {
  const schedule = scheduleOn(usual, changes, date);
  return WORK_SCHEDULE_INFO[schedule].weekdays.includes(weekday(date));
}

export interface LeaveDaysResult {
  /** The dates that are working days (days off and holidays removed). */
  workDates: string[];
  /** Working days applied for; a half day counts 0.5. */
  workingDays: number;
  /** VL/SL credit taken: 1.25 a day on a compressed week, 1 on a standard week. */
  creditDays: number;
  /** The most CTO hours the days can hold. */
  hours: number;
  /** True if any of the days falls on a compressed week. */
  compressed: boolean;
}

/** Days applied for under the schedule in force on each date. */
export function leaveDays(
  dates: readonly string[],
  holidays: ReadonlySet<string>,
  usual: WorkSchedule,
  changes: readonly ScheduleChange[],
  halfDays: readonly string[] = [],
): LeaveDaysResult {
  const halfDaySet = new Set(halfDays);
  const workDates = normalizeDates(dates).filter(
    (date) => !holidays.has(date) && isWorkday(usual, changes, date),
  );

  let workingDays = 0;
  let creditDays = 0;
  let hours = 0;
  let compressed = false;
  for (const date of workDates) {
    const schedule = scheduleOn(usual, changes, date);
    const part = halfDaySet.has(date) ? 0.5 : 1;
    workingDays += part;
    creditDays += part * creditPerDay(schedule);
    hours += part * WORK_SCHEDULE_INFO[schedule].hours;
    if (schedule === 'COMPRESSED') {
      compressed = true;
    }
  }

  return {
    workDates,
    workingDays: roundTo3(workingDays),
    creditDays: roundTo3(creditDays),
    hours: roundTo3(hours),
    compressed,
  };
}

/** Rounds to 3 decimals so sums like 0.625 + 0.625 don't show floating-point noise. */
function roundTo3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
