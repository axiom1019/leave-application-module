/*
 * The credit date rules with no database, from the GAS app's credits.test.ts: months of credit earned
 * (at each month-end), and the date a COC lapses: December 31 of the year after it is earned.
 */
import { describe, expect, it } from 'vitest';
import { cocExpiresOn, cocLapsedOn } from '@leave/shared';
import { addMonths, cocRemaining, monthsBetween, tardinessDays, type CreditApp } from './credits.rules';

describe('leave credits', () => {
  it('counts months and COC lapse dates', () => {
    expect(monthsBetween('2026-09-30', '2026-12-01')).toBe(2);
    expect(monthsBetween('2026-10-31', '2026-11-30')).toBe(1);
    expect(monthsBetween('2026-10-15', '2026-11-25')).toBe(1);
    expect(monthsBetween('2026-12-01', '2026-12-01')).toBe(0);
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2025-12-05', 12)).toBe('2026-12-05');
  });

  it('turns late and undertime minutes into days of VL', () => {
    expect(tardinessDays(104)).toBe(0.217);
    expect(tardinessDays(480)).toBe(1);
  });
});

describe('COC lapse date (Dec 31 of the next year)', () => {
  it('lets COC earned any day of 2026 be used until December 31, 2027', () => {
    for (const earnedOn of ['2026-01-05', '2026-12-30']) {
      expect(cocExpiresOn(earnedOn)).toBe('2027-12-31');
      expect(cocLapsedOn(earnedOn, '2027-12-31')).toBe(false);
      expect(cocLapsedOn(earnedOn, '2028-01-01')).toBe(true);
    }
  });

  it('uses COC for CTO taken on December 31, 2027 but not on January 3, 2028', () => {
    const coc = [{ entryId: 'a', earnedOn: '2026-01-05', hours: 8, reference: 'OT' }];
    const cto = (date: string): CreditApp => ({
      leaveType: 'CTO',
      status: 'APPROVED',
      filedOn: date,
      dates: [date],
      workingDays: 1,
      creditDays: 1,
      hours: 4,
    });
    expect(cocRemaining(coc, [cto('2027-12-31')]).get('a')).toBe(4);
    expect(cocRemaining(coc, [cto('2028-01-03')]).get('a')).toBe(8);
  });
});
