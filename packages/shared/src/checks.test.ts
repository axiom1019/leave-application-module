import { describe, expect, it } from 'vitest';
import { asOfProblem, dayTimesProblem, isDaysAmount, parseAmount } from './checks';

describe('sense checks', () => {
  it('reads amounts strictly', () => {
    expect(parseAmount('1,250.5')).toBe(1250.5);
    expect(parseAmount('')).toBeUndefined();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('12abc')).toBeNull();
    expect(isDaysAmount('12.5')).toBe(true);
    expect(isDaysAmount('-5')).toBe(false);
    expect(isDaysAmount('99999')).toBe(false);
  });
  it('keeps the leave card date sensible', () => {
    expect(asOfProblem('2026-11-30', '2026-12-16')).toBeNull();
    expect(asOfProblem('2027-03-31', '2026-12-16')).toContain('future');
    expect(asOfProblem('1990-01-31', '2026-12-16')).toContain('years ago');
  });
  it('keeps the four DTR times in order', () => {
    expect(dayTimesProblem({ amIn: '06:50', amOut: '12:03', pmIn: '12:45', pmOut: '16:05' })).toBeNull();
    expect(dayTimesProblem({ amIn: '', amOut: '12:03', pmIn: '', pmOut: '16:05' })).toBeNull();
    expect(dayTimesProblem({ amIn: '17:00', amOut: '08:00', pmIn: '', pmOut: '' })).toContain('morning');
    expect(dayTimesProblem({ amIn: '08:00', amOut: '07:00', pmIn: '', pmOut: '' })).toContain(
      'earlier than AM in',
    );
  });
});
