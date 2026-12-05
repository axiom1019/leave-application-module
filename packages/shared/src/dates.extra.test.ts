// Extra date cases added in the rebuild (not in the GAS tests): a leave that runs over New Year
// between dates in both years. Checked against the GAS version's output.
import { describe, expect, it } from 'vitest';
import { formatInclusiveDates } from './dates';

describe('formatInclusiveDates across New Year', () => {
  it('closes the first year before a run that crosses into the next', () => {
    const dates = [
      '2026-11-11',
      '2026-11-27',
      '2026-12-27',
      '2026-12-31',
      '2027-01-01',
      '2027-01-06',
      '2027-01-25',
    ];
    expect(formatInclusiveDates(dates)).toBe(
      'Nov 11, 27, Dec 27, 2026; Dec 31, 2026 – Jan 1, 2027; Jan 6, 25, 2027',
    );
  });
});
