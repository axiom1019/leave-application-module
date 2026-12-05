/*
 * The spreadsheet cell readers for "Import staff and credits" (dates and numbers as Excel gives them).
 */
import { describe, expect, it } from 'vitest';
import { num, toIsoDate, yes } from './importStaff.rules';

describe('import cells', () => {
  it('reads dates in the forms Excel exports', () => {
    expect(toIsoDate('2026-10-31')).toBe('2026-10-31');
    expect(toIsoDate('10/31/2026')).toBe('2026-10-31');
    expect(toIsoDate('October 31, 2026')).toBe('2026-10-31');
    expect(toIsoDate('')).toBe('');
    expect(toIsoDate('13/45/2026')).toBe('invalid');
    expect(toIsoDate('someday')).toBe('invalid');
  });

  it('reads numbers with commas, blanks and yes/no', () => {
    expect(num('57,165')).toBe(57165);
    expect(num(' ')).toBeUndefined();
    expect(num('1.2.3')).toBeNaN();
    // As in the GAS app, letters are dropped, so "abc" reads as 0.
    expect(num('abc')).toBe(0);
    expect(yes('Yes')).toBe(true);
    expect(yes('✓')).toBe(true);
    expect(yes('no')).toBe(false);
  });
});
