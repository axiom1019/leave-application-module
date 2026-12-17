/*
 * The spreadsheet cell readers for "Import staff and credits" (dates and numbers as Excel gives them).
 */
import type { Division } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { checkRow, num, toIsoDate, yes } from './importStaff.rules';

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
    // Letters are a problem, not 0 (the Playwright run on 2026-12-17 found "abc" saved as 0).
    expect(num('abc')).toBeNaN();
    expect(yes('Yes')).toBe(true);
    expect(yes('✓')).toBe(true);
    expect(yes('no')).toBe(false);
  });
});

describe('import rows', () => {
  const afd = { id: 'd1', code: 'AFD', name: 'Administrative and Finance Division' } as Division;
  const row = { lastName: 'Cruz', firstName: 'Ana', email: 'ana.cruz@example.com', division: 'AFD' };

  it('accepts a new person without a position (they fill it in under My profile)', () => {
    expect(checkRow(row, 0, undefined, [afd], new Set()).problems).toEqual([]);
  });

  it('still needs the name, email and division of a new person', () => {
    expect(checkRow({ email: 'x' }, 0, undefined, [afd], new Set()).problems).toEqual([
      'missing or invalid email',
      'missing last name',
      'missing first name',
      'missing division',
    ]);
  });
});
