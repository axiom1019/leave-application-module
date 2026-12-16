/*
 * A double click must not save the same COC, late/undertime or Travel Order entry twice.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CocDto } from '@leave/shared';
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

describe('double clicks do not save twice', () => {
  it('refuses the same COC entry within two minutes and allows it later', async () => {
    const hr = await w.api('hr');
    const entry = { earnedOn: '2026-11-02', hours: 8, reference: 'OT-R1' };
    ok(await hr.post(`/api/credits/${w.ids.staff}/coc`, entry));
    expect(err(await hr.post(`/api/credits/${w.ids.staff}/coc`, entry)).code).toBe('CONFLICT');
    ok(await hr.post(`/api/credits/${w.ids.staff}/coc`, { ...entry, reference: 'OT-R2' }));
    vi.setSystemTime(NOW + 3 * 60_000);
    const list = ok<CocDto[]>(await hr.post(`/api/credits/${w.ids.staff}/coc`, entry));
    expect(list.filter((x) => x.reference === 'OT-R1')).toHaveLength(2);
  });

  it('refuses the same late and undertime entry twice in a row', async () => {
    const hr = await w.api('hr');
    const entry = { month: '2026-11', minutes: 30 };
    ok(await hr.post(`/api/credits/${w.ids.staff}/tardiness`, entry));
    expect(err(await hr.post(`/api/credits/${w.ids.staff}/tardiness`, entry)).code).toBe('CONFLICT');
  });

  it('refuses the same Travel Order on the same dates', async () => {
    const staff = await w.api('staff');
    const mark = { kind: 'TRAVEL_ORDER', number: 'TO-2026-15', dateFrom: '2026-11-24', dateTo: '2026-11-25' };
    ok(await staff.post('/api/dtr/me/marks', mark));
    expect(err(await staff.post('/api/dtr/me/marks', mark)).code).toBe('CONFLICT');
    ok(await staff.post('/api/dtr/me/marks', { ...mark, number: 'TO-2026-16' }));
  });
});
