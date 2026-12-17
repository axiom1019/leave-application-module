import { describe, expect, it } from 'vitest';
import { leaveDays, memoChanges, scheduleOn } from './scheduleRules';

describe('office hours memos', () => {
  const memo = memoChanges([{ dateFrom: '2026-12-21', dateTo: '2026-12-23', schedule: 'MEMO_8_TO_5' }]);
  const compressed = [{ from: '2026-12-14', schedule: 'COMPRESSED' as const }];

  it('holds only on its dates, over the person\u2019s own schedule', () => {
    expect(scheduleOn('STANDARD', [...compressed, ...memo], '2026-12-22')).toBe('MEMO_8_TO_5');
    expect(scheduleOn('STANDARD', [...compressed, ...memo], '2026-12-18')).toBe('COMPRESSED');
    expect(scheduleOn('STANDARD', [...compressed, ...memo], '2026-12-28')).toBe('COMPRESSED');
  });

  it('counts leave days by the memo: 8 hours a day, Friday included', () => {
    expect(
      leaveDays(['2026-12-21', '2026-12-22'], new Set(), 'STANDARD', [...compressed, ...memo]),
    ).toMatchObject({
      workingDays: 2,
      creditDays: 2,
      hours: 16,
    });
    expect(
      leaveDays(['2026-12-28', '2027-01-01'], new Set(), 'STANDARD', [...compressed, ...memo]),
    ).toMatchObject({
      workingDays: 1,
      creditDays: 1.25,
    });
  });
});
