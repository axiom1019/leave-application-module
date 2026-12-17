/*
 * Ace's rules of 2026-12-17 (same as the GAS app's leaveLimits.test.ts): leave can't be longer than
 * the credits left, signatories see what is left, and only sick leave may be filed for past days.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationDetail } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { creditsOf, file, lineOf, saveCredits } from '../../testing/creditHelpers';
import { getAs } from '../../testing/leaveHelpers';

const PH = { location: 'PH' as const };
const SICK = { sick: 'OUTPATIENT' as const, illness: 'Flu' };

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

let w: World;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW }); // Tuesday 2026-12-01, Manila
  w = await seedWorld();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('leave limits', () => {
  it('refuses vacation leave longer than the days left, counting leave on hold', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 2, 1);
    const e = err(await file(w, 'staff', 'VL', ['2026-12-07', '2026-12-08', '2026-12-09'], PH));
    expect(e.message).toContain('2 days of Vacation Leave left');
    ok(await file(w, 'staff', 'VL', ['2026-12-07', '2026-12-08'], PH));
    expect(err(await file(w, 'staff', 'VL', ['2026-12-14'], PH)).message).toContain('on hold');
  });

  it('sick leave beyond its balance comes out of vacation leave, up to what VL has', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 2, 1);
    // 1 SL + 2 VL = 3 days at most.
    const four = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'];
    expect(err(await file(w, 'staff', 'SL', four, SICK)).message).toContain('at most 3');
    const app = ok<ApplicationDetail>(await file(w, 'staff', 'SL', ['2026-12-07', '2026-12-08'], SICK));
    expect(app.creditsLeft).toEqual([
      { label: 'Sick Leave', unit: 'days', before: 1, thisApplication: 1, after: 0, note: '' },
      { label: 'Vacation Leave', unit: 'days', before: 2, thisApplication: 1, after: 1, note: '' },
    ]);
    const mine = await creditsOf(w, 'staff');
    expect(lineOf(mine, 'SL').available).toBe(0);
    expect(lineOf(mine, 'VL').available).toBe(1);
    expect(err(await file(w, 'staff', 'VL', ['2026-12-14', '2026-12-15'], PH)).message).toContain(
      '1 day of Vacation Leave left',
    );
  });

  it('forced leave also needs the vacation leave', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 0, 5);
    expect(err(await file(w, 'staff', 'FL', ['2026-12-07'])).message).toContain('Vacation Leave left');
  });

  it('only sick leave can be filed for days that have passed', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 10, 10);
    expect(err(await file(w, 'staff', 'VL', ['2026-11-27'], PH)).message).toContain('Only sick leave');
    expect(err(await file(w, 'staff', 'SPL', ['2026-11-27'], PH)).message).toContain('Only sick leave');
    ok(await file(w, 'staff', 'SL', ['2026-11-27'], SICK));
    ok(await file(w, 'staff', 'VL', ['2026-12-01'], PH)); // today is fine
  });

  it('the application shows the credits left to signatories', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 5, 5);
    const app = ok<ApplicationDetail>(await file(w, 'staff', 'VL', ['2026-12-07', '2026-12-08'], PH));
    const seen = await getAs(w, 'chief', app.applicationId);
    expect(seen.creditsLeft).toEqual([
      { label: 'Vacation Leave', unit: 'days', before: 5, thisApplication: 2, after: 3, note: '' },
    ]);
  });
});
