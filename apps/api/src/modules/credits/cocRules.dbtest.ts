/*
 * The COC and CTO rules Ace set on 2026-12-15 (CSC-DBM JC No. 2, s. 2004 and the office's 2-hour rule)
 * against the real leave_test database: COC worked out from overtime (1 or 1.5 per hour, 2-hour
 * minimum, 40 hours a month, 120-hour balance), CTO at most 5 days, and the monthly Certificate of COC
 * Earned with the CTO taken from it.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CocCertificateDto, CocDto } from '@leave/shared';
import { dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { approve, file, setPerson } from '../../testing/creditHelpers';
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

async function overtime(employeeId: string, earnedOn: string, hours: number) {
  const hr = await w.api('hr');
  return hr.post(`/api/credits/${employeeId}/coc`, {
    earnedOn,
    hours,
    reference: `OT ${earnedOn}`,
    kind: 'OVERTIME',
  });
}

/** The entry for the date (the list is newest first, so a later date already saved would come first). */
const newest = (list: CocDto[], date?: string) =>
  (date === undefined ? list[0] : list.find((entry) => entry.earnedOn === date)) as CocDto;

describe('COC from overtime', () => {
  it('earns 1 per hour on a working day and 1.5 on a weekend, holiday or day off', async () => {
    // Seeded with the yearly holidays off; turn this one back on.
    await prisma.holiday.update({ where: { date: dayToDate('2026-11-30') }, data: { removed: false } });
    const tuesday = newest(ok(await overtime(w.ids.staff, '2026-11-24', 3)));
    expect([tuesday.hours, tuesday.overtimeHours, tuesday.rate]).toEqual([3, 3, 1]);
    expect(newest(ok(await overtime(w.ids.staff, '2026-11-28', 4))).hours).toBe(6);
    expect(newest(ok(await overtime(w.ids.staff, '2026-11-30', 2))).hours).toBe(3);
    // Friday is a working day on a standard week, a day off on a compressed one.
    expect(newest(ok(await overtime(w.ids.staff, '2026-11-27', 2)), '2026-11-27').hours).toBe(2);
    await setPerson(w, 'cos', { workSchedule: 'COMPRESSED' });
    expect(newest(ok(await overtime(w.ids.cos, '2026-11-27', 2))).hours).toBe(3);
  });

  it('gives nothing for overtime under 2 hours', async () => {
    const short = err(await overtime(w.ids.staff, '2026-11-24', 1.5));
    expect(short.message).toContain('under 2 hours');
  });

  it('counts at most 40 hours of COC a month', async () => {
    // At most 16 hours of overtime on one day, so the 40 hours are spread over several days.
    for (const day of ['2026-11-16', '2026-11-17', '2026-11-18']) {
      ok(await overtime(w.ids.staff, day, 10));
    }
    const capped = newest(ok(await overtime(w.ids.staff, '2026-11-24', 15)));
    expect(capped.hours).toBe(10);
    expect(capped.note).toContain('at most 40 hours');
    expect(err(await overtime(w.ids.staff, '2026-11-25', 3)).message).toContain('at most 40 hours');
    // A new month starts again.
    expect(newest(ok(await overtime(w.ids.staff, '2026-12-01', 3))).hours).toBe(3);
  });

  it('never lets the unused balance go over 120 hours', async () => {
    const hr = await w.api('hr');
    const opening = { earnedOn: '2026-10-01', hours: 110, reference: 'Balance', kind: 'EARNED' };
    ok(await hr.post(`/api/credits/${w.ids.staff}/coc`, opening));
    const capped = newest(ok(await overtime(w.ids.staff, '2026-11-24', 12)));
    expect(capped.hours).toBe(10);
    expect(capped.note).toContain('may not go over 120');
    const more = { earnedOn: '2026-11-25', hours: 1, reference: 'Fix', kind: 'EARNED' };
    expect(err(await hr.post(`/api/credits/${w.ids.staff}/coc`, more)).message).toContain('over 120');
  });
});

describe('CTO availment', () => {
  it('allows at most 5 working days in one application', async () => {
    for (const day of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']) {
      ok(await overtime(w.ids.staff, day, 10));
    }
    const hr = await w.api('hr');
    ok(
      await hr.post(`/api/credits/${w.ids.staff}/coc`, {
        earnedOn: '2026-10-01',
        hours: 40,
        reference: 'B',
        kind: 'EARNED',
      }),
    );
    const week = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'];
    const six = err(await file(w, 'staff', 'CTO', week, { hours: 48 }));
    expect(six.message).toContain('at most 5 working days');
    ok(await file(w, 'staff', 'CTO', week.slice(0, 5), { hours: 40 }));
  });
});

describe('Certificate of COC Earned', () => {
  it('lists each month with COC earned and the CTO taken from it, and prints it', async () => {
    ok(await overtime(w.ids.staff, '2026-11-24', 8));
    const app = ok(await file(w, 'staff', 'CTO', ['2026-12-07'], { hours: 4 }));
    await approve(w, app.applicationId);

    const staff = await w.api('staff');
    const certs = ok<CocCertificateDto[]>(await staff.get('/api/credits/me/coc-certificates'));
    expect(certs).toHaveLength(1);
    const nov = certs[0] as CocCertificateDto;
    expect([nov.month, nov.hours, nov.dateIssued, nov.issued, nov.validUntil]).toEqual([
      '2026-11',
      8,
      '2026-11-30',
      true,
      '2027-12-31',
    ]);
    expect(nov.uses).toEqual([
      { date: '2026-12-07', reference: app.applicationId, usedHours: 4, remainingHours: 4 },
    ]);

    const form = ok<{ html: string }>(
      await staff.get(`/api/credits/${w.ids.staff}/coc-certificates/2026-11/form`),
    );
    expect(form.html).toContain('Certificate of COC Earned');
    expect(form.html).toContain('Valid Until');
    expect(form.html).toContain('Republic of the Philippines');
    expect(form.html).toContain('data:image/png;base64,');
    expect(form.html).toContain(app.applicationId);

    // Others can't print it; HR can.
    const cos = await w.api('cos');
    expect(err(await cos.get(`/api/credits/${w.ids.staff}/coc-certificates/2026-11/form`)).code).toBe(
      'NOT_FOUND',
    );
    const hr = await w.api('hr');
    ok(await hr.get(`/api/credits/${w.ids.staff}/coc-certificates/2026-11/form`));
    expect(err(await hr.get(`/api/credits/${w.ids.staff}/coc-certificates/2026-10/form`)).code).toBe(
      'NOT_FOUND',
    );
  });
});
