/*
 * Work schedules, half days, late/undertime and the SPL year rule against the real leave_test database,
 * ported from the GAS app's credits.test.ts (same test names). The printed CSC Form No. 6 line for
 * wellness leave is checked in Phase 6.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreditLine, TardinessDto, WeekScheduleRow } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { creditsOf, file, lineOf, saveCredits, setPerson } from '../../testing/creditHelpers';
import { formAs } from '../../testing/leaveHelpers';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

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

const vlOf = async (): Promise<CreditLine> => lineOf(await creditsOf(w, 'staff'), 'VL');
const threeDays = ['2026-12-10', '2026-12-11', '2026-12-14'];

describe('work schedules, half days and late deductions', () => {
  it('takes 1.25 a day and 0.625 a half day on a compressed week, and skips Fridays', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 10, 10);
    await setPerson(w, 'staff', { workSchedule: 'COMPRESSED' });
    // Thu Dec 10 (half) and Fri Dec 11 (day off on a compressed week) and Mon Dec 14.
    const app = ok(await file(w, 'staff', 'VL', threeDays, { location: 'PH', halfDays: ['2026-12-10'] }));
    expect(app.workingDays).toBe(1.5);
    expect((await vlOf()).onHold).toBe(1.875);
    // On an 8-hour schedule the same days count as they are, Friday included.
    w = await seedWorld();
    const app2 = ok(await file(w, 'staff', 'VL', threeDays, { location: 'PH', halfDays: ['2026-12-10'] }));
    expect(app2.workingDays).toBe(2.5);
    expect((await vlOf()).onHold).toBe(2.5);
  });

  it('refuses a half day that is not one of the working days picked', async () => {
    await setPerson(w, 'staff', { workSchedule: 'COMPRESSED' });
    const e = err(
      await file(w, 'staff', 'VL', ['2026-12-11', '2026-12-14'], {
        location: 'PH',
        halfDays: ['2026-12-11'],
      }),
    );
    expect(e.message).toContain('half day');
  });

  it('deducts recorded late and undertime from VL at hours / 8 + minutes / 480', async () => {
    await saveCredits(w, 'staff', '2026-09-30', 10, 10);
    const before = (await vlOf()).used;
    const hr = await w.api('hr');
    const path = `/api/credits/${w.ids.staff}/tardiness`;
    // 1 hour 44 minutes = 104 minutes, as in the calculator: 104 / 480 = 0.217 day.
    const rows = ok<TardinessDto[]>(await hr.post(path, { month: '2026-10', minutes: 104, remarks: 'DTR' }));
    expect(rows[0]?.days).toBe(0.217);
    // A month before the leave card date is already in the balance and is not taken again.
    ok(await hr.post(path, { month: '2026-09', minutes: 36 }));
    expect((await vlOf()).used).toBe(before + 0.217);
    const ao = await w.api('ao');
    expect(err(await ao.post(path, { month: '2026-10', minutes: 10 })).code).toBe('FORBIDDEN');
    const cos = err(await hr.post(`/api/credits/${w.ids.cos}/tardiness`, { month: '2026-10', minutes: 10 }));
    expect(cos.message).toContain('COS');
  });

  it('refuses a month that has not come yet, and lets HR undo an entry', async () => {
    const hr = await w.api('hr');
    const path = `/api/credits/${w.ids.staff}/tardiness`;
    expect(err(await hr.post(path, { month: '2027-01', minutes: 10 })).message).toBe(
      'That month has not come yet.',
    );
    const rows = ok<TardinessDto[]>(await hr.post(path, { month: '2026-11', minutes: 30 }));
    expect(ok<TardinessDto[]>(await hr.del(`/api/credits/tardiness/${rows[0]?.entryId}`))).toEqual([]);
    expect(err(await hr.del(`/api/credits/tardiness/${rows[0]?.entryId}`)).message).toBe('Entry not found.');
  });
});

describe('schedules that change week to week', () => {
  it('counts each leave date by the schedule HR set for its week', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 10, 10);
    const hr = await w.api('hr');
    // Compressed for the week of Dec 7, back to skeletal from Dec 14.
    const change = (week: string, schedule: string) =>
      hr.put('/api/schedules', { week, changes: [{ employeeId: w.ids.staff, schedule }] });
    ok(await change('2026-12-07', 'COMPRESSED'));
    const wk = ok<WeekScheduleRow[]>(await change('2026-12-14', 'STANDARD'));
    expect(wk.find((row) => row.employeeId === w.ids.staff)?.schedule).toBe('STANDARD');
    const dec7 = ok<WeekScheduleRow[]>(await hr.get('/api/schedules?week=2026-12-07'));
    expect(dec7.find((row) => row.employeeId === w.ids.staff)?.schedule).toBe('COMPRESSED');
    // Thu 10 + Fri 11 (compressed week: Fri off) and Thu 17 + Fri 18 (skeletal week).
    const dates = ['2026-12-10', '2026-12-11', '2026-12-17', '2026-12-18'];
    const app = ok(await file(w, 'staff', 'VL', dates, { location: 'PH' }));
    expect(app.workingDays).toBe(3);
    expect((await vlOf()).onHold).toBe(3.25);
    const staff = await w.api('staff');
    const me = ok(await staff.get('/api/auth/me'));
    expect(me.me.scheduleChanges.map((c: { from: string }) => c.from)).toEqual(['2026-12-07', '2026-12-14']);
    // Only HR and administrators set schedules; weeks start on Monday.
    expect(err(await staff.put('/api/schedules', { week: '2026-12-07', changes: [] })).code).toBe(
      'FORBIDDEN',
    );
    expect(err(await hr.get('/api/schedules?week=2026-12-08')).code).toBe('VALIDATION');
    const audited = await prisma.auditLog.count({ where: { action: 'SET_SCHEDULE' } });
    expect(audited).toBe(2);
  });
});

describe('special privilege leave and wellness for regular staff', () => {
  it('refuses SPL for dates outside the year it is filed (filed Dec 29 for Jan 1 to 3)', async () => {
    vi.setSystemTime(Date.parse('2026-12-29T02:00:00Z'));
    const e = err(await file(w, 'staff', 'SPL', ['2027-01-04', '2027-01-05'], { location: 'PH' }));
    expect(e.message).toContain('only be filed for dates in 2026');
    const mixed = err(await file(w, 'staff', 'SPL', ['2026-12-31', '2027-01-04'], { location: 'PH' }));
    expect(mixed.message).toContain('2026');
    ok(await file(w, 'staff', 'SPL', ['2026-12-30', '2026-12-31'], { location: 'PH' }));
  });

  it('gives regular staff 5 days of wellness leave a year, printed on CSC Form No. 6', async () => {
    const app = ok(await file(w, 'staff', 'WELLNESS', ['2026-12-07', '2026-12-08']));
    expect(lineOf(await creditsOf(w, 'staff'), 'WELLNESS').available).toBe(3);
    const html = (await formAs(w, 'staff', app.applicationId)).html;
    expect(html).toContain('APPLICATION FOR LEAVE');
    expect(html).toContain('Wellness Leave');
    expect(html).not.toContain('FORM-ASHRDD-031');
  });
});
