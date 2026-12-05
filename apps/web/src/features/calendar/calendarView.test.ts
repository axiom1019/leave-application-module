/*
 * The leave calendar's filters, totals and CSV download, on a small made-up month.
 */
import { describe, expect, it } from 'vitest';
import type { LeaveCalendarDto } from '@leave/shared';
import { buildView, calendarCsv, shiftMonth } from './calendarView';

const person = (id: string, name: string, days: LeaveCalendarDto['people'][number]['days']) => ({
  employeeId: id,
  name,
  position: 'Engineer II',
  divisionId: 'd1',
  divisionCode: 'TSD',
  divisionName: 'Technical Services Division',
  employmentType: 'REGULAR' as const,
  isActive: true,
  days,
});

const data: LeaveCalendarDto = {
  month: '2026-12',
  days: [
    { date: '2026-12-07', holiday: '' },
    { date: '2026-12-08', holiday: 'Feast of the Immaculate Conception' },
  ],
  people: [
    person('a', 'BAUTISTA, Carlo', [
      { date: '2026-12-07', applicationId: 'LA-1', half: false },
      { date: '2026-12-08', applicationId: 'LA-2', half: true },
    ]),
    person('b', 'CRUZ, Ana', []),
  ],
  applications: {
    'LA-1': {
      applicationId: 'LA-1',
      leaveType: 'VL',
      leaveTypeLabel: 'Vacation Leave',
      inclusiveDates: 'Dec 7, 2026',
      workingDays: 1,
      status: 'APPROVED',
      statusLabel: 'Approved',
      filedOn: '2026-12-01',
    },
    'LA-2': {
      applicationId: 'LA-2',
      leaveType: 'SL',
      leaveTypeLabel: 'Sick Leave',
      inclusiveDates: 'Dec 8, 2026',
      workingDays: 0.5,
      status: 'PENDING',
      statusLabel: 'For signature',
      filedOn: '2026-12-01',
    },
  },
};

const all = { division: '', query: '', approvedOnly: false, onlyOnLeave: false };

describe('leave calendar view', () => {
  it('counts days by leave type and filters', () => {
    const view = buildView(data, all);
    expect(view.staffOnLeave).toBe(1);
    expect(view.dayCount).toBe(1.5);
    expect(view.totals(view.people[0]!)).toEqual({ VL: 1, SL: 0.5 });
    expect(buildView(data, { ...all, approvedOnly: true }).dayCount).toBe(1);
    expect(buildView(data, { ...all, onlyOnLeave: true }).people).toHaveLength(1);
    expect(buildView(data, { ...all, query: 'cruz' }).people.map((p) => p.employeeId)).toEqual(['b']);
  });

  it('downloads the sheet as CSV', () => {
    const lines = calendarCsv(data, buildView(data, all)).split('\r\n');
    expect(lines[0]).toBe('"Monitoring of leave of absence, December 2026"');
    expect(lines[1]).toContain('"7 (MON)","8 (TUE)","Total VL","Total SL"');
    expect(lines[2]).toContain('"BAUTISTA, Carlo","Engineer II","TSD","VL","SL (half)","1","0.5"');
  });

  it('moves between months across the year end', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});
