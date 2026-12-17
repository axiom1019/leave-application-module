/*
 * Ace 2026-12-17: the Philippine holidays repeat every year on their own; the ones announced each year
 * are added by hand. Against the real leave_test database (same cases as the GAS app's holidays.test.ts).
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BootstrapDto, HolidayDto } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { file } from '../../testing/creditHelpers';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

let w: World;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-16T03:00:00Z') });
  w = await seedWorld({ yearlyHolidays: true });
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

const find = (list: HolidayDto[], date: string) => list.find((h) => h.date === date);

describe('yearly holidays', () => {
  it('are there every year without HR typing them, and leave files around them', async () => {
    const hr = await w.api('hr');
    const list = ok<HolidayDto[]>(await hr.get('/api/holidays'));
    expect(find(list, '2026-12-25')?.name).toBe('Christmas Day');
    expect(find(list, '2027-03-25')?.name).toBe('Maundy Thursday');
    expect(find(list, '2027-08-30')?.name).toBe('National Heroes Day');
    expect(find(list, '2031-06-12')?.name).toBe('Independence Day');
    expect(find(list, '2027-12-30')).toMatchObject({ yearly: true, removed: false });
    const boot = ok<BootstrapDto>(await hr.get('/api/bootstrap'));
    expect(boot.holidays.some((h) => h.date === '2027-01-01')).toBe(true);

    expect(
      err(await file(w, 'staff', 'SPL', ['2026-12-24', '2026-12-25'], { location: 'PH' })).message,
    ).toContain('holidays');
    const staff = await w.api('staff');
    expect(err(await staff.del('/api/holidays/2026-12-24')).code).toBe('FORBIDDEN');
  });

  it('can be turned off for one year (moved by proclamation) and back on; announced ones are added by hand', async () => {
    const hr = await w.api('hr');
    let list = ok<HolidayDto[]>(await hr.del('/api/holidays/2027-08-21'));
    expect(find(list, '2027-08-21')).toMatchObject({ yearly: true, removed: true });
    expect(find(list, '2028-08-21')).toMatchObject({ removed: false });
    const boot = ok<BootstrapDto>(await hr.get('/api/bootstrap'));
    expect(boot.holidays.some((h) => h.date === '2027-08-21')).toBe(false);
    list = ok(await hr.post('/api/holidays', { date: '2027-08-23', name: 'Ninoy Aquino Day (moved)' }));
    expect(find(list, '2027-08-23')).toMatchObject({ yearly: false, removed: false });
    list = ok(await hr.del('/api/holidays/2027-08-21'));
    expect(find(list, '2027-08-21')).toMatchObject({ name: 'Ninoy Aquino Day', removed: false });
    ok(await hr.post('/api/holidays', { date: '2027-02-06', name: 'Chinese New Year' }));
    list = ok(await hr.del('/api/holidays/2027-02-06'));
    expect(find(list, '2027-02-06')).toBeUndefined();
    // A renamed yearly holiday keeps the new name; removing it turns it off instead of deleting it.
    list = ok(await hr.post('/api/holidays', { date: '2027-12-24', name: 'Christmas Eve (no work)' }));
    expect(find(list, '2027-12-24')).toMatchObject({ name: 'Christmas Eve (no work)', yearly: true });
    list = ok(await hr.del('/api/holidays/2027-12-24'));
    expect(find(list, '2027-12-24')).toMatchObject({ name: 'Christmas Eve', removed: true });
  });
});
