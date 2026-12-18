/*
 * SPL, forced leave and wellness left as of the leave card date, from HR's summary (Ace, 2026-12-18).
 * Same cases as the GAS app's yearlyOpening.test.ts.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreditHistoryDto, CreditsDto, ImportRowResult } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, PEOPLE, seedWorld, type World } from '../../testing/dbFixtures';
import { creditsOf, file, lineOf } from '../../testing/creditHelpers';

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

const PH = { location: 'PH' as const };

describe('yearly allowances from the leave card date', () => {
  it('starts SPL, forced leave and wellness from what was left, and counts only leave after that date', async () => {
    // Leave in the app before the date is already in HR's figure.
    ok(await file(w, 'staff', 'SPL', ['2026-12-01'], PH));
    const hr = await w.api('hr');
    const all = ok<CreditsDto[]>(
      await hr.put(`/api/credits/${w.ids.staff}`, {
        asOf: '2026-12-01',
        vlBalance: 10,
        slBalance: 8,
        splLeft: 1,
        flLeft: 2,
        wellnessLeft: 0,
      }),
    );
    const saved = all.find((c) => c.employeeId === w.ids.staff);
    expect([saved?.splLeft, saved?.flLeft, saved?.wellnessLeft]).toEqual([1, 2, 0]);
    const c = await creditsOf(w, 'staff');
    const spl = lineOf(c, 'SPL');
    expect([spl.used, spl.onHold, spl.available]).toEqual([2, 0, 1]);
    expect(lineOf(c, 'FL').available).toBe(2);
    expect(lineOf(c, 'WELLNESS').available).toBe(0);
    expect(spl.note).toContain('1 left as of December 1, 2026');
    // The filing check uses the same figure.
    expect(err(await file(w, 'staff', 'SPL', ['2026-12-14', '2026-12-15'], PH)).message).toContain(
      'Special Privilege Leave',
    );
    ok(await file(w, 'staff', 'SPL', ['2026-12-14'], PH));
    expect(lineOf(await creditsOf(w, 'staff'), 'SPL').available).toBe(0);
    expect(err(await file(w, 'staff', 'WELLNESS', ['2026-12-16'])).message).toContain('Wellness');
    // Transaction details show the opening line.
    const staff = await w.api('staff');
    const history = ok<CreditHistoryDto[]>(await staff.get('/api/credits/me/history'));
    const splHistory = history.find((h) => h.code === 'SPL');
    expect(splHistory?.transactions.map((t) => t.description)).toContain(
      'Used by December 1, 2026 (leave card)',
    );
  });

  it('blank figures keep the full allowance, and a figure from last year is ignored', async () => {
    const hr = await w.api('hr');
    const save = (body: object) =>
      hr.put(`/api/credits/${w.ids.staff}`, { vlBalance: 10, slBalance: 8, ...body });
    ok(await save({ asOf: '2026-11-30' }));
    expect(lineOf(await creditsOf(w, 'staff'), 'SPL').available).toBe(3);
    ok(await save({ asOf: '2025-12-31', splLeft: 0 }));
    expect(lineOf(await creditsOf(w, 'staff'), 'SPL').available).toBe(3);
  });

  it('import reads SPL, forced leave and wellness left, and checks them', async () => {
    const owner = await w.api('owner');
    const base = { email: PEOPLE.staff, vlBalance: '10', slBalance: '8', asOf: '2026-12-01' };
    const bad = ok<ImportRowResult[]>(
      await owner.post('/api/import/staff', {
        apply: false,
        rows: [
          { ...base, splLeft: '4' },
          { email: PEOPLE.cos, wellnessLeft: '2' },
        ],
      }),
    );
    expect(bad[0]?.problems.join()).toContain('SPL left should be a number from 0 to 3');
    expect(bad[1]?.problems.join()).toContain('needs the VL/SL balance');
    ok(
      await owner.post('/api/import/staff', {
        apply: true,
        rows: [{ ...base, splLeft: '2', flLeft: '5', wellnessLeft: '1' }],
      }),
    );
    const c = await creditsOf(w, 'staff');
    expect([lineOf(c, 'SPL').available, lineOf(c, 'FL').available, lineOf(c, 'WELLNESS').available]).toEqual([
      2, 5, 1,
    ]);
    // Importing VL/SL again for the same date keeps the figures.
    ok(await owner.post('/api/import/staff', { apply: true, rows: [base] }));
    expect(lineOf(await creditsOf(w, 'staff'), 'SPL').available).toBe(2);
  });
});
