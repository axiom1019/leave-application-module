/*
 * The credit date rules with no database, from the GAS app's credits.test.ts: months of credit earned
 * (at each month-end) and the date a COC lapses.
 */
import { describe, expect, it } from 'vitest';
import { addMonths, monthsBetween, tardinessDays } from './credits.rules';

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
