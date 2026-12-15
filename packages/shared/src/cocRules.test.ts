import { describe, expect, it } from 'vitest';
import { cocFromOvertime, ctoAvailmentProblem, monthEnd, overtimeRate } from './cocRules';

describe('overtimeRate', () => {
  const none = new Set<string>();
  it('is 1 on a working day and 1.5 on a weekend, holiday or day off', () => {
    expect(overtimeRate('2026-11-24', none, 'STANDARD', [])).toBe(1);
    expect(overtimeRate('2026-11-28', none, 'STANDARD', [])).toBe(1.5);
    expect(overtimeRate('2026-11-24', new Set(['2026-11-24']), 'STANDARD', [])).toBe(1.5);
    expect(overtimeRate('2026-11-27', none, 'STANDARD', [])).toBe(1);
    expect(overtimeRate('2026-11-27', none, 'COMPRESSED', [])).toBe(1.5);
  });
});

describe('cocFromOvertime', () => {
  it('needs at least 2 hours', () => {
    expect(cocFromOvertime(1.5, 1, 0, 0).credited).toBe(0);
    expect(cocFromOvertime(2, 1.5, 0, 0).credited).toBe(3);
  });
  it('stops at 40 hours a month and a 120-hour balance', () => {
    expect(cocFromOvertime(10, 1.5, 35, 0)).toMatchObject({ computed: 15, credited: 5 });
    expect(cocFromOvertime(10, 1, 0, 115)).toMatchObject({ computed: 10, credited: 5 });
    expect(cocFromOvertime(10, 1, 0, 115).note).toContain('120');
    expect(cocFromOvertime(4, 1, 40, 0).credited).toBe(0);
  });
});

describe('ctoAvailmentProblem', () => {
  it('wants half-day or whole-day blocks of the schedule', () => {
    expect(ctoAvailmentProblem(4, 1, ['STANDARD'])).toBe('');
    expect(ctoAvailmentProblem(12, 2, ['STANDARD'])).toBe('');
    expect(ctoAvailmentProblem(6, 1, ['STANDARD'])).toContain('blocks of 4');
    expect(ctoAvailmentProblem(5, 1, ['COMPRESSED'])).toBe('');
    expect(ctoAvailmentProblem(8, 1, ['COMPRESSED'])).toContain('blocks of 5');
  });
  it('allows at most 5 working days', () => {
    expect(ctoAvailmentProblem(40, 5, ['STANDARD'])).toBe('');
    expect(ctoAvailmentProblem(48, 6, ['STANDARD'])).toContain('at most 5');
  });
});

describe('monthEnd', () => {
  it('gives the last day of the month', () => {
    expect(monthEnd('2026-02')).toBe('2026-02-28');
    expect(monthEnd('2026-12')).toBe('2026-12-31');
  });
});
