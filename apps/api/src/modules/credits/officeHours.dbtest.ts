/*
 * Ace 2026-12-17: on a holiday week Central Office sometimes sets 8:00 AM to 5:00 PM for the rest of the
 * week by memo; without a memo, skeletal and compressed stay. Against the real leave_test database.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DtrDto, OfficeHoursDto, WeekScheduleRow } from '@leave/shared';
import { dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';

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

async function punch(date: string, amIn: string, amOut: string, pmIn: string, pmOut: string) {
  const upload = await prisma.biometricUpload.upsert({
    where: { id: '00000000-0000-0000-0000-000000000002' },
    create: {
      id: '00000000-0000-0000-0000-000000000002',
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

const dayOf = (dtr: DtrDto, date: string) => dtr.days.find((d) => d.date === date);

describe('office hours memos', () => {
  it('sets 8:00 to 5:00 on the DTR for everyone on the memo dates; HR adds and removes memos', async () => {
    await prisma.employee.update({ where: { id: w.ids.staff }, data: { workSchedule: 'COMPRESSED' } });
    await punch('2026-11-26', '07:55', '12:00', '12:40', '17:00');
    await punch('2026-11-27', '08:05', '12:00', '12:40', '17:00');
    const hr = await w.api('hr');
    const dtr = async (who: string) => ok<DtrDto>(await hr.get(`/api/dtr/${who}?month=2026-11`));

    const before = await dtr(w.ids.staff);
    expect(dayOf(before, '2026-11-26')).toMatchObject({ schedule: 'COMPRESSED', undertimeMinutes: 60 });
    expect(dayOf(before, '2026-11-27')?.status).toBe('DAY_OFF');

    const list = ok<OfficeHoursDto[]>(
      await hr.post('/api/schedules/office-hours', {
        dateFrom: '2026-11-26',
        dateTo: '2026-11-27',
        memo: 'RO Memo 2026-88',
      }),
    );
    expect(list).toHaveLength(1);
    const after = await dtr(w.ids.staff);
    expect(dayOf(after, '2026-11-26')).toMatchObject({
      schedule: 'MEMO_8_TO_5',
      undertimeMinutes: 0,
      lateMinutes: 0,
    });
    expect(dayOf(after, '2026-11-27')).toMatchObject({ schedule: 'MEMO_8_TO_5', lateMinutes: 5 });
    expect(dayOf(after, '2026-11-25')?.schedule).toBe('COMPRESSED');
    // Someone with no schedule changes of their own gets the memo too.
    expect(dayOf(await dtr(w.ids.cos), '2026-11-27')?.schedule).toBe('MEMO_8_TO_5');
    // The Work schedules page shows people's own schedules, not the memo.
    const week = ok<WeekScheduleRow[]>(await hr.get('/api/schedules?week=2026-11-23'));
    expect(week.find((r) => r.employeeId === w.ids.staff)?.schedule).toBe('COMPRESSED');

    expect(
      err(
        await hr.post('/api/schedules/office-hours', {
          dateFrom: '2026-11-27',
          dateTo: '2026-11-30',
          memo: 'Other',
        }),
      ).code,
    ).toBe('CONFLICT');
    expect(
      err(
        await hr.post('/api/schedules/office-hours', {
          dateFrom: '2026-11-27',
          dateTo: '2026-11-20',
          memo: 'Back',
        }),
      ).code,
    ).toBe('VALIDATION');
    const staff = await w.api('staff');
    expect(
      err(
        await staff.post('/api/schedules/office-hours', {
          dateFrom: '2026-12-01',
          dateTo: '2026-12-01',
          memo: 'Mine',
        }),
      ).code,
    ).toBe('FORBIDDEN');

    expect(ok<OfficeHoursDto[]>(await hr.del(`/api/schedules/office-hours/${list[0]!.id}`))).toHaveLength(0);
    expect(dayOf(await dtr(w.ids.staff), '2026-11-27')?.status).toBe('DAY_OFF');
  });
});
