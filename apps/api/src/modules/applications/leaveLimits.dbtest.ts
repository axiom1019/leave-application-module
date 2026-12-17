/*
 * Ace's rules of 2026-12-17 (same as the GAS app's leaveLimits.test.ts): leave can't be longer than
 * the credits left, signatories see what is left, and only sick leave may be filed for past days.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationDetail } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { file, saveCredits } from '../../testing/creditHelpers';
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

  it('refuses sick leave longer than the sick leave left', async () => {
    await saveCredits(w, 'staff', '2026-11-30', 2, 0);
    expect(err(await file(w, 'staff', 'SL', ['2026-11-27'], SICK)).message).toContain('Sick Leave left');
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
