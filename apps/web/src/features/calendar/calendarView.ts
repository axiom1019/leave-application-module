/*
 * What the leave calendar page shows, worked out from GET /api/calendar, ported from the GAS app's
 * LeaveCalendarPage: the filters, totals per leave type, people on leave per day, division groups,
 * and the "Download for Sheets (CSV)" file.
 */
import {
  LEAVE_SHORT,
  LEAVE_TYPES,
  toCsv,
  weekday,
  type LeaveCalendarDto,
  type LeaveTypeCode,
} from '@leave/shared';

export type Person = LeaveCalendarDto['people'][number];
export interface Filters {
  division: string;
  query: string;
  approvedOnly: boolean;
  onlyOnLeave: boolean;
}

/** One colour per leave type: the ink for text and the wash behind it. */
const COLOURS: Partial<Record<LeaveTypeCode, [string, string]>> = {
  VL: ['#1d4ed8', '#dbe6fe'],
  FL: ['#4338ca', '#e0e7ff'],
  SL: ['#b42318', '#fee4e2'],
  SPL: ['#7e22ce', '#f3e8ff'],
  ML: ['#be185d', '#fce7f3'],
  PL: ['#0f766e', '#ccfbf1'],
  SOLO: ['#c2410c', '#ffedd5'],
  WELLNESS: ['#067647', '#dcfae6'],
  CTO: ['#b54708', '#fef0c7'],
  HOME: ['#854d0e', '#fef9c3'],
};
export const colour = (code: LeaveTypeCode): [string, string] => COLOURS[code] ?? ['#374151', '#e5e7eb'];
/** The columns the office's sheet always has, in its order; other types appear when used. */
const SHEET_ORDER: LeaveTypeCode[] = ['VL', 'SL', 'SPL', 'ML', 'WELLNESS', 'CTO', 'HOME'];
export const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
export function shiftMonth(month: string, by: number): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}
export const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function buildView(data: LeaveCalendarDto, f: Filters) {
  const keep = (id: string) => !f.approvedOnly || data.applications[id]?.status === 'APPROVED';
  const q = f.query.toLowerCase();
  const people = data.people
    .map((p) => ({ ...p, days: p.days.filter((d) => keep(d.applicationId)) }))
    .filter(
      (p) =>
        (!f.division || p.divisionId === f.division) &&
        (!q || `${p.name} ${p.position}`.toLowerCase().includes(q)) &&
        (!f.onlyOnLeave || p.days.length > 0),
    );
  const codeOf = (id: string): LeaveTypeCode => data.applications[id]?.leaveType ?? 'OTHERS';
  const used = new Set(people.flatMap((p) => p.days.map((d) => codeOf(d.applicationId))));
  const codes = [
    ...SHEET_ORDER,
    ...LEAVE_TYPES.map((t) => t.code).filter((c) => !SHEET_ORDER.includes(c) && used.has(c)),
  ];
  const totals = (p: Person) => {
    const t: Partial<Record<LeaveTypeCode, number>> = {};
    for (const d of p.days) {
      const code = codeOf(d.applicationId);
      t[code] = (t[code] ?? 0) + (d.half ? 0.5 : 1);
    }
    return t;
  };
  const perDay = new Map<string, number>();
  for (const p of people) {
    for (const d of p.days) {
      perDay.set(d.date, (perDay.get(d.date) ?? 0) + 1);
    }
  }
  const busiest = [...perDay.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const staffOnLeave = people.filter((p) => p.days.length > 0).length;
  const dayCount = people.reduce((n, p) => n + p.days.reduce((m, d) => m + (d.half ? 0.5 : 1), 0), 0);
  // Rows grouped by division, as on the sheet.
  const groups: { name: string; code: string; people: Person[] }[] = [];
  for (const p of people) {
    const last = groups.at(-1);
    if (last && last.name === p.divisionName) {
      last.people.push(p);
    } else {
      groups.push({ name: p.divisionName, code: p.divisionCode, people: [p] });
    }
  }
  return { people, groups, codes, totals, perDay, busiest, staffOnLeave, dayCount, codeOf };
}

export type CalendarView = ReturnType<typeof buildView>;

/** The sheet as CSV: a title line, the header, then one line per person (as the GAS app's download). */
export function calendarCsv(data: LeaveCalendarDto, view: CalendarView): string {
  const head = [
    'No.',
    'Name',
    'Position',
    'Division',
    ...data.days.map((d) => `${Number(d.date.slice(8))} (${(WEEKDAY[weekday(d.date)] ?? '').toUpperCase()})`),
    ...view.codes.map((c) => `Total ${LEAVE_SHORT[c]}`),
  ];
  const rows = view.people.map((p, i) => {
    const t = view.totals(p);
    return [
      i + 1,
      p.name,
      p.position,
      p.divisionCode || p.divisionName,
      ...data.days.map((d) =>
        p.days
          .filter((x) => x.date === d.date)
          .map((x) => `${LEAVE_SHORT[view.codeOf(x.applicationId)]}${x.half ? ' (half)' : ''}`)
          .join(' + '),
      ),
      ...view.codes.map((c) => fmt(t[c] ?? 0)),
    ];
  });
  return toCsv([[`Monitoring of leave of absence, ${monthLabel(data.month)}`], head, ...rows]);
}
