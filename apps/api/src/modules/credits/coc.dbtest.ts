/*
 * COC and CTO against the real leave_test database, ported from the GAS app's credits.test.ts (same
 * test names): CTO is built from the COC hours HR records, filed in hours, lapses after December 31 of the year after it is earned, and HR
 * can deduct hours (oldest COC first, never more than is left) and undo it. The printed CTO line on the
 * form is checked in Phase 6.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CocDto } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { approve, creditsOf, file, lineOf } from '../../testing/creditHelpers';
import { formAs } from '../../testing/leaveHelpers';
import { listCoc } from './coc.service';
import { creditsFor } from './credits.data';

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

async function addCoc(who: 'hr' | 'cos', employeeId: string, body: Record<string, unknown>) {
  const api = await w.api(who);
  return api.post(`/api/credits/${employeeId}/coc`, body);
}

describe('leave credits', () => {
  it('lets regular staff earn COC and file CTO in hours', async () => {
    const none = err(await file(w, 'staff', 'CTO', ['2026-12-07'], { hours: 4 }));
    expect(none.message).toContain('0 hours of Compensatory Time-Off');
    ok(await addCoc('hr', w.ids.staff, { earnedOn: '2026-11-02', hours: 8, reference: 'OT-R1' }));
    const app = ok(await file(w, 'staff', 'CTO', ['2026-12-07'], { hours: 4 }));
    expect((await formAs(w, 'staff', app.applicationId)).html).toContain(
      'Compensatory Time-Off (CTO), 4 hours',
    );
    expect(lineOf(await creditsOf(w, 'staff'), 'CTO').available).toBe(0.5);
    // Staff see their own COC and when it lapses, but nobody else's.
    const staff = await w.api('staff');
    const mine = ok<CocDto[]>(await staff.get('/api/credits/me/coc'));
    expect(mine.map((entry) => [entry.expiresOn, entry.remainingHours])).toEqual([['2027-12-31', 8]]);
    expect(err(await staff.get(`/api/credits/${w.ids.cos}/coc`)).code).toBe('FORBIDDEN');
  });

  it('builds CTO from recorded COC hours, uses them up, and lets them lapse after a year', async () => {
    expect(err(await file(w, 'cos', 'CTO', ['2026-12-07'])).message).toContain(
      '0 hours of Compensatory Time-Off',
    );
    const own = await addCoc('cos', w.ids.cos, { earnedOn: '2026-11-20', hours: 8, reference: 'OT-1' });
    expect(err(own).code).toBe('FORBIDDEN');
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2024-11-20', hours: 8, reference: 'Lapsed' }));
    ok(
      await addCoc('hr', w.ids.cos, { earnedOn: '2026-11-20', hours: 12, reference: 'OT authority 2026-15' }),
    );
    expect(lineOf(await creditsOf(w, 'cos'), 'CTO').available).toBe(1.5);
    expect(err(await file(w, 'cos', 'CTO', ['2026-12-07', '2026-12-08'])).code).toBe('VALIDATION');
    const a = ok(await file(w, 'cos', 'CTO', ['2026-12-07']));
    await approve(w, a.applicationId);
    const cto = lineOf(await creditsOf(w, 'cos'), 'CTO');
    expect([cto.used, cto.available]).toEqual([1, 0.5]);
    const hr = await w.api('hr');
    const entries = ok<CocDto[]>(await hr.get(`/api/credits/${w.ids.cos}/coc`));
    expect(entries.map((entry) => entry.remainingHours)).toEqual([4, 0]);
    ok(await hr.del(`/api/credits/coc/${entries[0]?.entryId}`));
    expect(lineOf(await creditsOf(w, 'cos'), 'CTO').available).toBeLessThanOrEqual(0);
  });
});

describe('COC lapse date', () => {
  it('keeps COC earned in 2026 usable until December 31, 2027 and lapses it on January 1, 2028', async () => {
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2026-01-05', hours: 8, reference: 'OT-Jan' }));
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2026-11-30', hours: 8, reference: 'OT-Nov' }));
    const hr = await w.api('hr');
    const entries = ok<CocDto[]>(await hr.get(`/api/credits/${w.ids.cos}/coc`));
    expect(entries.map((entry) => entry.expiresOn)).toEqual(['2027-12-31', '2027-12-31']);
    // Sign-in sessions don't last a year, so the later dates are read straight from the database.
    const cos = await prisma.employee.findUniqueOrThrow({ where: { id: w.ids.cos } });
    expect(lineOf(await creditsFor(prisma, cos, '2027-12-31'), 'CTO').available).toBe(2);
    expect(lineOf(await creditsFor(prisma, cos, '2028-01-01'), 'CTO').available).toBe(0);
    vi.setSystemTime(Date.parse('2028-01-01T02:00:00Z'));
    expect((await listCoc(w.ids.cos)).map((entry) => entry.remainingHours)).toEqual([0, 0]);
  });
});

describe('CTO in hours', () => {
  it('uses the hours the applicant chose, prints them, and refuses more than the days allow or the COC left', async () => {
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2026-11-02', hours: 10, reference: 'OT-7' }));
    const tooMany = err(await file(w, 'cos', 'CTO', ['2026-12-07'], { hours: 9 }));
    expect(tooMany.message).toContain('more than the 1 working day');
    const noCoc = err(await file(w, 'cos', 'CTO', ['2026-12-07', '2026-12-08'], { hours: 12 }));
    expect(noCoc.message).toContain('10 hours of Compensatory Time-Off (CTO) left');
    const app = ok(await file(w, 'cos', 'CTO', ['2026-12-07'], { hours: 4 }));
    expect((await formAs(w, 'cos', app.applicationId)).html).toContain(
      'Compensatory Time-Off (CTO), 4 hours',
    );
    // 4 of the 10 hours are on hold; 6 are left.
    const cto = lineOf(await creditsOf(w, 'cos'), 'CTO');
    expect(cto.onHold).toBe(0.5);
    expect(cto.available).toBe(0.75);
    expect(err(await file(w, 'cos', 'CTO', ['2026-12-09'], { hours: 6.5 })).code).toBe('VALIDATION');
    // CTO is taken in half-day or whole-day blocks (JC No. 2, s. 2004, 5.9.1).
    expect(err(await file(w, 'cos', 'CTO', ['2026-12-09'], { hours: 6 })).message).toContain('blocks of 4');
    ok(await file(w, 'cos', 'CTO', ['2026-12-09'], { hours: 4 }));
  });
});

describe('HR adds and deducts CTO', () => {
  it('lets HR deduct hours, oldest COC first, but not more than is left, and undo it', async () => {
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2026-10-05', hours: 8, reference: 'OT-1' }));
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2026-11-02', hours: 8, reference: 'OT-2' }));
    const deduct = { earnedOn: '2026-11-20', reference: 'Paper CTO', kind: 'DEDUCTED' };
    expect(err(await addCoc('hr', w.ids.cos, { ...deduct, hours: 17 })).message).toContain('Only 16 hours');
    const after = ok<CocDto[]>(await addCoc('hr', w.ids.cos, { ...deduct, hours: 10 }));
    const ded = after.find((entry) => entry.kind === 'DEDUCTED') as CocDto;
    expect(ded.hours).toBe(10);
    expect(after.find((entry) => entry.reference === 'OT-1')?.remainingHours).toBe(0);
    expect(after.find((entry) => entry.reference === 'OT-2')?.remainingHours).toBe(6);
    // Stored as negative hours.
    expect(Number((await prisma.cocEntry.findUnique({ where: { id: ded.entryId } }))?.hours)).toBe(-10);
    const cto = lineOf(await creditsOf(w, 'cos'), 'CTO');
    expect(cto.available).toBe(0.75);
    expect(cto.used).toBe(1.25);
    // Undo the deduction.
    const hr = await w.api('hr');
    ok(await hr.del(`/api/credits/coc/${ded.entryId}`));
    expect(lineOf(await creditsOf(w, 'cos'), 'CTO').available).toBe(2);
    expect(err(await hr.del(`/api/credits/coc/${ded.entryId}`)).message).toBe('COC entry not found.');
    // Staff cannot change their own credits.
    const own = await addCoc('cos', w.ids.cos, { earnedOn: '2026-11-20', hours: 8, reference: 'x' });
    expect(err(own).code).toBe('FORBIDDEN');
  });

  it('refuses a COC dated in the future', async () => {
    const e = err(await addCoc('hr', w.ids.cos, { earnedOn: '2026-12-02', hours: 8, reference: 'OT-9' }));
    expect(e.message).toBe('The COC date is in the future.');
  });

  it('lets two HR deductions at once take no more than is left', async () => {
    ok(await addCoc('hr', w.ids.cos, { earnedOn: '2026-11-02', hours: 8, reference: 'OT-1' }));
    const deduct = { earnedOn: '2026-11-20', reference: 'Paper CTO', kind: 'DEDUCTED', hours: 6 };
    const results = await Promise.all([addCoc('hr', w.ids.cos, deduct), addCoc('hr', w.ids.cos, deduct)]);
    expect(results.map((response) => response.status).sort()).toEqual([200, 400]);
    expect(lineOf(await creditsOf(w, 'cos'), 'CTO').available).toBe(0.25);
  });
});
