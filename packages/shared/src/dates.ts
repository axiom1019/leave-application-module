/*
 * Date helpers. Leave dates travel and are stored as 'YYYY-MM-DD' Manila calendar days, so these
 * functions work on those strings and never depend on the computer's own time zone.
 * Ported from the GAS app's shared/dates.ts; dates.test.ts proves the behaviour is unchanged.
 */
import { MANILA_OFFSET_MS } from './constants';

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date such as '2026-02-28' (and false for '2026-02-30'). */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Manila calendar date for an instant. */
export function manilaDate(ms: number): string {
  return new Date(ms + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD HH:mm' in Manila time. */
export function manilaDateTime(ms: number): string {
  const iso = new Date(ms + MANILA_OFFSET_MS).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function isWeekend(isoDate: string): boolean {
  const day = weekday(isoDate);
  return day === 0 || day === 6;
}

/** Sorted, with duplicates removed. */
export function normalizeDates(dates: readonly string[]): string[] {
  return [...new Set(dates)].sort();
}

/**
 * Working days among the chosen dates: days off (weekends, or Fridays on a compressed week) and
 * holidays are left out.
 */
export function workingDates(
  dates: readonly string[],
  holidays: ReadonlySet<string>,
  weekdays: readonly number[] = [1, 2, 3, 4, 5],
): string[] {
  return normalizeDates(dates).filter((date) => weekdays.includes(weekday(date)) && !holidays.has(date));
}

/** Working days among the chosen dates, counting each half day as 0.5. */
export function countWorkingDays(
  dates: readonly string[],
  holidays: ReadonlySet<string>,
  weekdays?: readonly number[],
  halfDays: readonly string[] = [],
): number {
  const halfDaySet = new Set(halfDays);
  let total = 0;
  for (const date of workingDates(dates, holidays, weekdays)) {
    if (halfDaySet.has(date)) {
      total += 0.5;
    } else {
      total += 1;
    }
  }
  return total;
}

/** Every calendar day from start to end inclusive (at most 400 days, as a safety limit). */
export function dateRange(start: string, end: string): string[] {
  const days: string[] = [];
  for (let date = start; date <= end && days.length < 400; date = addDays(date, 1)) {
    days.push(date);
  }
  return days;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_MONTH_NAMES = MONTH_NAMES.map((name) => name.slice(0, 3));

/** '2026-12-01' → 'December 1, 2026'. */
export function formatLongDate(isoDate: string): string {
  const { year, monthIndex, day } = splitDate(isoDate);
  return `${MONTH_NAMES[monthIndex]} ${day}, ${year}`;
}

/** Splits '2026-12-01' into numbers. monthIndex is 0 for January. */
function splitDate(isoDate: string): { year: number; monthIndex: number; day: number } {
  const [year, month, day] = isoDate.split('-').map(Number);
  return { year: year ?? 0, monthIndex: (month ?? 1) - 1, day: day ?? 0 };
}

/**
 * Compact inclusive dates for item 6.C of the form, e.g. "Dec 1–3, 5, 2026" or
 * "Dec 29, 2026 – Jan 2, 2027". Consecutive calendar days (including weekends between them) are
 * joined into one range. The month name is written only when it changes, and the year once at
 * the end of each year's dates.
 */
export function formatInclusiveDates(dates: readonly string[]): string {
  const runs = groupIntoRuns(normalizeDates(dates));
  const finishedYears: string[] = [];
  let yearText = '';
  let year = -1;
  let lastMonth = -1;

  for (const [first, last] of runs) {
    const start = splitDate(first);
    const end = splitDate(last);

    const crossesYear = start.year !== end.year;

    // Close the text for the previous year when a new year starts (or a run crosses into the next one).
    if (yearText && (start.year !== year || crossesYear)) {
      finishedYears.push(`${yearText}, ${year}`);
      yearText = '';
    }

    // A run that crosses into the next year is written out in full on its own.
    if (crossesYear) {
      finishedYears.push(
        `${SHORT_MONTH_NAMES[start.monthIndex]} ${start.day}, ${start.year} – ` +
          `${SHORT_MONTH_NAMES[end.monthIndex]} ${end.day}, ${end.year}`,
      );
      year = -1;
      lastMonth = -1;
      continue;
    }

    if (start.year !== year) {
      year = start.year;
      lastMonth = -1;
    }

    let piece: string;
    if (start.monthIndex !== lastMonth) {
      piece = `${SHORT_MONTH_NAMES[start.monthIndex]} ${start.day}`;
    } else {
      piece = `${start.day}`;
    }
    lastMonth = start.monthIndex;

    if (first !== last) {
      if (start.monthIndex === end.monthIndex) {
        piece += `–${end.day}`;
      } else {
        piece += `–${SHORT_MONTH_NAMES[end.monthIndex]} ${end.day}`;
      }
      lastMonth = end.monthIndex;
    }

    if (yearText) {
      yearText += `, ${piece}`;
    } else {
      yearText = piece;
    }
  }

  if (yearText) {
    finishedYears.push(`${yearText}, ${year}`);
  }
  return finishedYears.join('; ');
}

/** ['2026-12-01', '2026-12-02', '2026-12-05'] → [['2026-12-01', '2026-12-02'], ['2026-12-05', '2026-12-05']]. */
function groupIntoRuns(sortedDates: string[]): [string, string][] {
  const runs: [string, string][] = [];
  for (const date of sortedDates) {
    const lastRun = runs[runs.length - 1];
    if (lastRun && addDays(lastRun[1], 1) === date) {
      lastRun[1] = date;
    } else {
      runs.push([date, date]);
    }
  }
  return runs;
}
