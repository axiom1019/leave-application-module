/*
 * A month's DTR against the real leave_test database: punches, weekends, holidays, compressed weeks.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttendanceSummaryRow, DtrDto } from '@leave/shared';
import { dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { fileAs, vacation } from '../../testing/leaveHelpers';

let w: World;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  w = await seedWorld();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

async function punch(
  date: string,
  amIn: string | null,
  amOut: string | null,
  pmIn: string | null,
  pmOut: string | null,
) {
  const upload = await prisma.biometricUpload.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      fileName: 't',
      dateFrom: dayToDate(date),
      dateTo: dayToDate(date),
      people: 1,
      days: 1,
      uploadedById: w.ids.hr,
    },
    update: {},
  });
  await prisma.attendanceDay.create({
    data: { employeeId: w.ids.staff, date: dayToDate(date), amIn, amOut, pmIn, pmOut, uploadId: upload.id },
  });
}

describe('DTR', () => {
  it('shows every day of the month with late, undertime, absences, weekends and holidays', async () => {
    // Seeded with the yearly holidays off; turn this one back on.
    await prisma.holiday.update({ where: { date: dayToDate('2026-11-30') }, data: { removed: false } });
    await punch('2026-11-26', '07:05', '12:01', '12:40', '16:00'); // Thu: 5 late
    await punch('2026-11-27', '06:50', '11:55', '12:30', '15:45'); // Fri: 20 undertime
    await punch('2026-11-25', null, null, null, null); // Wed: absent
    const staff = await w.api('staff');
    const dtr = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-11'));
    expect(dtr.days).toHaveLength(30);
    const day = (d: string) => dtr.days.find((x) => x.date === d);
    expect(day('2026-11-26')).toMatchObject({ amIn: '07:05', status: 'OK', lateMinutes: 5, late: true });
    expect(day('2026-11-27')).toMatchObject({ undertimeMinutes: 20, late: false });
    expect(day('2026-11-25')?.status).toBe('ABSENT');
    expect(day('2026-11-28')?.status).toBe('DAY_OFF');
    expect(day('2026-11-30')).toMatchObject({ status: 'HOLIDAY', holidayName: 'Bonifacio Day' });
    expect(day('2026-11-24')?.status).toBe('NOT_UPLOADED');
    expect(dtr.totals).toEqual({
      lateMinutes: 5,
      undertimeMinutes: 20,
      absentDays: 1,
      lateDays: 1,
      missingPunchDays: 0,
      leaveDays: 0,
    });
    expect(dtr.notLinked).toBe(true);
  });

  it('uses the compressed schedule in force that week (Friday off, out at 6:00)', async () => {
    await prisma.scheduleChange.create({
      data: {
        employeeId: w.ids.staff,
        effectiveFrom: dayToDate('2026-11-23'),
        schedule: 'COMPRESSED',
        createdById: w.ids.hr,
      },
    });
    await punch('2026-11-26', '07:00', '12:00', '12:30', '17:00');
    const hr = await w.api('hr');
    const dtr = ok<DtrDto>(await hr.get(`/api/dtr/${w.ids.staff}?month=2026-11`));
    expect(dtr.days.find((d) => d.date === '2026-11-26')).toMatchObject({
      schedule: 'COMPRESSED',
      undertimeMinutes: 60,
    });
    expect(dtr.days.find((d) => d.date === '2026-11-27')?.status).toBe('DAY_OFF');
  });

  it("lets only HR and the administrator read someone else's DTR", async () => {
    const staff = await w.api('staff');
    expect(err(await staff.get(`/api/dtr/${w.ids.hr}?month=2026-11`)).code).toBe('FORBIDDEN');
    expect(err(await staff.get('/api/dtr/me?month=2026-13')).code).toBe('VALIDATION');
  });
});

describe('DTR printout', () => {
  it('prints your own CS Form 48 with the Regional Director as In Charge; HR can print anyone', async () => {
    await punch('2026-11-26', '07:05', '12:01', '12:40', '16:00');
    const rd = await prisma.employee.findUniqueOrThrow({ where: { id: w.ids.rd } });
    const staff = await w.api('staff');
    const form = ok<{ html: string; fileName: string }>(await staff.get('/api/dtr/me/form?month=2026-11'));
    expect(form.html).toContain('DAILY TIME RECORD');
    expect(form.html).toContain(`${rd.lastName.toUpperCase()}</div>In Charge`);
    expect(form.fileName).toMatch(/^DTR 2026-11 /);
    expect(form.html).not.toContain('(Signature)');
    // A compressed week's Friday prints COMPRESSED, not the weekday name.
    await prisma.employee.update({ where: { id: w.ids.staff }, data: { workSchedule: 'COMPRESSED' } });
    const compressed = ok<{ html: string }>(await staff.get('/api/dtr/me/form?month=2026-11')).html;
    expect(compressed).toContain('>COMPRESSED<');
    expect(compressed).not.toContain('>FRIDAY<');
    expect(err(await staff.get(`/api/dtr/${w.ids.hr}/form?month=2026-11`)).code).toBe('FORBIDDEN');
    const hr = await w.api('hr');
    expect(ok<{ html: string }>(await hr.get(`/api/dtr/${w.ids.staff}/form?month=2026-11`)).html).toContain(
      '7:05',
    );
  });
});

describe('Travel Orders and Locator Slips', () => {
  it('prints a monthly DTR for regular staff and a quincena (1-15 or 16-end) for COS/JO', async () => {
    await punch('2026-11-03', '07:05', '12:01', '12:40', '16:00');
    await punch('2026-11-20', '06:55', '12:02', '12:30', '16:10');
    const staff = await w.api('staff');
    type Form = { html: string; fileName: string };
    const regular = ok<Form>(await staff.get('/api/dtr/me/form?month=2026-11&half=SECOND'));
    expect(regular.html).toContain('For the month of <span class="ln">November 2026</span>');
    expect(regular.fileName).not.toContain('16-30');

    await prisma.employee.update({ where: { id: w.ids.staff }, data: { employmentType: 'COS' } });
    expect(ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-11')).employmentType).toBe('COS');
    const first = ok<Form>(await staff.get('/api/dtr/me/form?month=2026-11&half=FIRST'));
    expect(first.html).toContain('For the period <span class="ln">November 1-15, 2026</span>');
    expect(first.html).toContain('<td>7:05</td>');
    expect(first.html).not.toContain('<td>6:55</td>');
    expect(first.fileName).toContain('2026-11 1-15');
    const second = ok<Form>(await staff.get('/api/dtr/me/form?month=2026-11&half=SECOND')).html;
    expect(second).toContain('November 16-30, 2026');
    expect(second).toContain('<td>6:55</td>');
    expect(second).not.toContain('<td>7:05</td>');
    // No period chosen: the first half. A wrong one is refused.
    expect(ok<Form>(await staff.get('/api/dtr/me/form?month=2026-11')).html).toContain('November 1-15, 2026');
    expect(err(await staff.get('/api/dtr/me/form?month=2026-11&half=THIRD')).code).toBe('VALIDATION');
  });

  it('lets staff mark days with a Travel Order No.; those days count no late or absence', async () => {
    await punch('2026-11-25', null, null, null, null);
    await punch('2026-11-26', null, null, '13:10', '16:00');
    const staff = await w.api('staff');
    const to = ok<{ markId: string }>(
      await staff.post('/api/dtr/me/marks', {
        kind: 'TRAVEL_ORDER',
        number: 'TO-2026-15',
        dateFrom: '2026-11-24',
        dateTo: '2026-11-25',
      }),
    );
    await staff.post('/api/dtr/me/marks', {
      kind: 'LOCATOR_SLIP',
      number: '88',
      dateFrom: '2026-11-26',
      dateTo: '2026-11-26',
      part: 'AM',
    });
    const dtr = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-11'));
    const day = (d: string) => dtr.days.find((x) => x.date === d);
    expect(day('2026-11-24')).toMatchObject({ status: 'TRAVEL', marks: [{ number: 'TO-2026-15' }] });
    expect(day('2026-11-25')?.status).toBe('TRAVEL');
    expect(day('2026-11-26')).toMatchObject({ status: 'OK', lateMinutes: 10 });
    expect(dtr.totals.absentDays).toBe(0);
    expect(dtr.marks).toHaveLength(2);
    const form = ok<{ html: string }>(await staff.get('/api/dtr/me/form?month=2026-11'));
    expect(form.html).toContain('T.O. No. TO-2026-15');

    // Removing it brings the absence back; someone else can't remove it.
    const other = await w.api('cos');
    expect(err(await other.del(`/api/dtr/marks/${to.markId}`)).code).toBe('NOT_FOUND');
    expect((await staff.del(`/api/dtr/marks/${to.markId}`)).status).toBe(204);
    const after = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-11'));
    expect(after.days.find((x) => x.date === '2026-11-25')?.status).toBe('ABSENT');
    expect(
      await prisma.auditLog.count({ where: { action: { in: ['ADD_TRAVEL_MARK', 'REMOVE_TRAVEL_MARK'] } } }),
    ).toBe(3);
  });

  it('checks the dates, and lets only HR add marks for someone else', async () => {
    const staff = await w.api('staff');
    const bad = { kind: 'LOCATOR_SLIP', number: '1', dateFrom: '2026-11-26', dateTo: '2026-11-25' };
    expect(err(await staff.post('/api/dtr/me/marks', bad)).code).toBe('VALIDATION');
    const halfOverDays = {
      kind: 'LOCATOR_SLIP',
      number: '1',
      dateFrom: '2026-11-25',
      dateTo: '2026-11-26',
      part: 'AM',
    };
    expect(err(await staff.post('/api/dtr/me/marks', halfOverDays)).code).toBe('VALIDATION');
    const good = { kind: 'TRAVEL_ORDER', number: '9', dateFrom: '2026-11-25', dateTo: '2026-11-25' };
    expect(err(await staff.post(`/api/dtr/${w.ids.cos}/marks`, good)).code).toBe('FORBIDDEN');
    const hr = await w.api('hr');
    expect((await hr.post(`/api/dtr/${w.ids.cos}/marks`, good)).status).toBe(201);
  });
});

describe('leave on the DTR', () => {
  it('counts signed leave as leave, shows leave still being signed without counting it', async () => {
    const app = await fileAs(w, 'staff', vacation(['2026-12-07', '2026-12-08', '2026-12-09']));
    await punch('2026-12-09', '07:00', '12:00', null, null);
    const staff = await w.api('staff');

    // Still being signed: shown, the days still read as no data / half absent.
    let dtr = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-12'));
    let day = dtr.days.find((d) => d.date === '2026-12-07');
    expect(day?.status).toBe('NOT_UPLOADED');
    expect(day?.leave[0]).toMatchObject({ code: 'VL', approved: false });

    // Approved, with the 9th as a half day: the afternoon (no punches) is the leave.
    const row = await prisma.application.findUniqueOrThrow({ where: { id: app.applicationId } });
    await prisma.application.update({
      where: { id: app.applicationId },
      data: { status: 'APPROVED', details: { ...(row.details as object), halfDays: ['2026-12-09'] } },
    });
    dtr = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-12'));
    day = dtr.days.find((d) => d.date === '2026-12-07');
    expect(day).toMatchObject({ status: 'LEAVE', leave: [{ label: 'Vacation Leave', part: 'WHOLE_DAY' }] });
    expect(dtr.days.find((d) => d.date === '2026-12-09')).toMatchObject({
      status: 'OK',
      leave: [{ part: 'PM', approved: true }],
    });
    expect(dtr.totals.leaveDays).toBe(2.5);
    const form = ok<{ html: string }>(await staff.get('/api/dtr/me/form?month=2026-12'));
    expect(form.html).toContain('VACATION LEAVE');
    expect(form.html).toContain('VL (1/2 day)');
  });
});

describe('HR tools', () => {
  it('lets HR fix a missed punch with a reason, and a later upload keeps the fix', async () => {
    await prisma.employee.update({ where: { id: w.ids.staff }, data: { biometricId: '4' } });
    await punch('2026-11-26', '07:00', null, '12:40', '16:00');
    const hr = await w.api('hr');
    const fix = {
      amIn: '07:00',
      amOut: '12:01',
      pmIn: '12:40',
      pmOut: '16:00',
      reason: 'Forgot to punch out, per logbook',
    };
    expect((await hr.put(`/api/attendance/days/${w.ids.staff}/2026-11-26`, fix)).status).toBe(204);
    await hr.post('/api/attendance/upload', {
      apply: true,
      fileName: 'again.xls',
      rows: [{ acNo: '4', name: 'X', date: '2026-11-26', part: 'AM', clockIn: '07:30', clockOut: '' }],
    });
    const staff = await w.api('staff');
    const day = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-11')).days.find(
      (d) => d.date === '2026-11-26',
    );
    expect(day).toMatchObject({
      amIn: '07:00',
      amOut: '12:01',
      status: 'OK',
      correction: { reason: fix.reason },
      correctedTimes: ['amOut'],
    });
    // A second fix adds to the altered times; the earlier one stays marked.
    await hr.put(`/api/attendance/days/${w.ids.staff}/2026-11-26`, { ...fix, pmOut: '16:05' });
    const again = ok<DtrDto>(await staff.get('/api/dtr/me?month=2026-11')).days.find(
      (d) => d.date === '2026-11-26',
    );
    expect(again?.correctedTimes).toEqual(['amOut', 'pmOut']);
    const form = ok<{ html: string }>(await staff.get('/api/dtr/me/form?month=2026-11'));
    expect(form.html).toContain('<td>7:00</td><td><b>12:01</b></td><td>12:40</td><td><b>4:05</b></td>');
    expect(err(await staff.put(`/api/attendance/days/${w.ids.staff}/2026-11-26`, fix)).code).toBe(
      'FORBIDDEN',
    );
    expect(
      err(await hr.put(`/api/attendance/days/${w.ids.staff}/2026-11-26`, { ...fix, reason: '' })).code,
    ).toBe('VALIDATION');
  });

  it("sums up everyone's month and sends late and undertime to leave credits once", async () => {
    await prisma.employee.update({ where: { id: w.ids.staff }, data: { biometricId: '4' } });
    await punch('2026-11-26', '07:05', '12:00', '12:40', '15:50'); // 5 late, 10 undertime
    const hr = await w.api('hr');
    const rows = ok<AttendanceSummaryRow[]>(await hr.get('/api/attendance/summary?month=2026-11'));
    expect(rows.find((r) => r.employeeId === w.ids.staff)).toMatchObject({
      lateMinutes: 5,
      undertimeMinutes: 10,
      linked: true,
      sentMinutes: null,
    });
    ok(await hr.post('/api/attendance/tardiness', { month: '2026-11' }));
    const again = ok<{ sent: number }>(await hr.post('/api/attendance/tardiness', { month: '2026-11' }));
    expect(again.sent).toBe(1);
    const entries = await prisma.tardiness.findMany({ where: { employeeId: w.ids.staff, deletedAt: null } });
    expect(entries.map((e) => [e.minutes, e.remarks])).toEqual([
      [15, 'From DTR: late 5 min, undertime 10 min'],
    ]);
    const after = ok<AttendanceSummaryRow[]>(await hr.get('/api/attendance/summary?month=2026-11'));
    expect(after.find((r) => r.employeeId === w.ids.staff)?.sentMinutes).toBe(15);
    expect(err(await hr.post('/api/attendance/tardiness', { month: '2027-01' })).code).toBe('VALIDATION');
  });

  it('refuses COC for overtime on a day the person was late', async () => {
    await punch('2026-11-26', '07:05', '12:00', '12:40', '19:00');
    const hr = await w.api('hr');
    const res = await hr.post(`/api/credits/${w.ids.staff}/coc`, {
      earnedOn: '2026-11-26',
      hours: 3,
      reference: 'OT',
      kind: 'OVERTIME',
    });
    expect(err(res).message).toMatch(/Late that day/);
  });
});
