/*
 * CS Form No. 48 printout: two copies, the day rows, the total and the In Charge line. Names are made up.
 */
import { describe, expect, it } from 'vitest';
import type { DtrDayDto, DtrDto } from '@leave/shared';
import { renderDtr } from './dtrForm';

const day = (date: string, extra: Partial<DtrDayDto>): DtrDayDto => ({
  date,
  weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
  schedule: 'STANDARD',
  holidayName: '',
  amIn: '',
  amOut: '',
  pmIn: '',
  pmOut: '',
  status: 'NOT_UPLOADED',
  lateMinutes: 0,
  undertimeMinutes: 0,
  late: false,
  marks: [],
  leave: [],
  correction: null,
  correctedTimes: [],
  ...extra,
});

const dtr: DtrDto = {
  employeeId: 'x',
  name: 'Juan D. Dela Peña',
  position: 'Engineer II',
  divisionName: 'TSD',
  divisionCode: 'TSD',
  employmentType: 'REGULAR',
  month: '2026-11',
  days: [
    day('2026-11-01', { status: 'DAY_OFF' }),
    day('2026-11-02', {
      status: 'OK',
      amIn: '07:40',
      amOut: '12:05',
      pmIn: '12:42',
      pmOut: '16:30',
      lateMinutes: 40,
      late: true,
      correctedTimes: ['amOut'],
    }),
    day('2026-11-03', { status: 'ABSENT' }),
    day('2026-11-04', {
      status: 'TRAVEL',
      marks: [{ kind: 'TRAVEL_ORDER', number: '2026-15', part: 'WHOLE_DAY' }],
    }),
    day('2026-11-05', {
      status: 'OK',
      pmIn: '13:00',
      pmOut: '16:00',
      marks: [{ kind: 'LOCATOR_SLIP', number: '88', part: 'AM' }],
    }),
    day('2026-11-06', {
      status: 'LEAVE',
      leave: [
        { applicationId: 'LA-1', code: 'VL', label: 'Vacation Leave', part: 'WHOLE_DAY', approved: true },
      ],
    }),
    day('2026-11-09', {
      status: 'OK',
      amIn: '07:00',
      amOut: '12:00',
      leave: [{ applicationId: 'LA-2', code: 'SL', label: 'Sick Leave', part: 'PM', approved: true }],
    }),
    day('2026-11-30', { status: 'HOLIDAY', holidayName: 'Bonifacio Day' }),
  ],
  totals: {
    lateMinutes: 40,
    undertimeMinutes: 35,
    absentDays: 1,
    lateDays: 1,
    missingPunchDays: 0,
    leaveDays: 0,
  },
  notLinked: false,
  marks: [],
};

describe('renderDtr', () => {
  const html = renderDtr({ dtr, inCharge: 'Rosa Villanueva' });

  it('prints two identical copies with the name, month and official hours', () => {
    expect(html.match(/Civil Service Form No\. 48/g)).toHaveLength(2);
    expect(html).toContain('JUAN D. DELA PEÑA');
    expect(html).toContain('November 2026');
    expect(html).toContain('Mon-Fri 7:00 AM - 12:00 NN, 1:00 - 4:00 PM');
    expect(html).toContain('ROSA VILLANUEVA</div>In Charge');
  });

  it('writes times in 12-hour form, day names, absences and holidays', () => {
    expect(html).toContain(
      '<td>7:40</td><td><b>12:05</b></td><td>12:42</td><td>4:30</td><td></td><td>40</td>',
    );
    expect(html).toContain('colspan="4">SUNDAY</td>');
    expect(html).toContain('colspan="4">ABSENT</td>');
    expect(html).toContain('HOLIDAY - BONIFACIO DAY');
  });

  it('prints times HR changed by hand in bold', () => {
    expect(html).toContain('<td><b>12:05</b></td>');
    expect(html).not.toContain('<b>7:40</b>');
  });

  it('writes Travel Order and Locator Slip numbers across the day or the half-day', () => {
    expect(html).toContain('colspan="4">T.O. No. 2026-15</td>');
    expect(html).toContain('colspan="2">L.S. No. 88</td><td>1:00</td><td>4:00</td>');
  });

  it('writes approved leave across the day, or across the half for a half day', () => {
    expect(html).toContain('colspan="4">VACATION LEAVE</td>');
    expect(html).toContain('<td>7:00</td><td>12:00</td><td class="note" colspan="2">SL (1/2 day)</td>');
  });

  it('totals late and undertime as hours and minutes', () => {
    expect(html).toContain('TOTAL&nbsp;</td><td>1</td><td>15</td>');
  });

  it('prints a quincena for COS/JO: only those days, the period in the header and their total', () => {
    const first = renderDtr({ dtr, inCharge: '', half: 'FIRST' });
    expect(first).toContain('For the period <span class="ln">November 1-15, 2026</span>');
    expect(first).toContain('<td>7:40</td>');
    expect(first).not.toContain('BONIFACIO DAY');
    expect(first).toContain('TOTAL&nbsp;</td><td>0</td><td>40</td>');
    const second = renderDtr({ dtr, inCharge: '', half: 'SECOND' });
    expect(second).toContain('November 16-30, 2026');
    expect(second).toContain('HOLIDAY - BONIFACIO DAY');
    expect(second).not.toContain('<td>7:40</td>');
  });
});
