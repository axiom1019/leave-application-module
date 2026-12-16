/*
 * A month's DTR against the real leave_test database: punches, weekends, holidays, compressed weeks.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DtrDto } from '@leave/shared';
import { dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';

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
    await prisma.holiday.create({ data: { date: dayToDate('2026-11-30'), name: 'Bonifacio Day' } });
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
    expect(err(await staff.get(`/api/dtr/${w.ids.hr}/form?month=2026-11`)).code).toBe('FORBIDDEN');
    const hr = await w.api('hr');
    expect(ok<{ html: string }>(await hr.get(`/api/dtr/${w.ids.staff}/form?month=2026-11`)).html).toContain(
      '7:05',
    );
  });
});
