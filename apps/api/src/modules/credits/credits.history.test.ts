/*
 * Transaction details with no database: each history lists what was earned and deducted, oldest first,
 * and ends at the "Available" figure of the same line in the credits table.
 */
import { describe, expect, it } from 'vitest';
import { buildCredits, type CreditApp, type CreditInputs } from './credits.rules';
import { buildHistory, monthEndsBetween } from './credits.history';

const app = (
  id: string,
  leaveType: CreditApp['leaveType'],
  dates: string[],
  status: CreditApp['status'] = 'APPROVED',
  hours?: number,
): CreditApp => ({
  id,
  leaveType,
  status,
  filedOn: dates[0] ?? '',
  dates,
  workingDays: dates.length,
  creditDays: dates.length,
  hours,
});

const person = (overrides: Partial<CreditInputs> = {}): CreditInputs => ({
  employeeId: 'e1',
  employeeName: 'Juan Dela Cruz',
  divisionName: 'AFD',
  divisionCode: 'AFD',
  employmentType: 'REGULAR',
  soloParent: true,
  compressedAny: false,
  asOf: '2026-09-15',
  vlBalance: 10,
  slBalance: 1,
  splLeft: null,
  flLeft: null,
  wellnessLeft: null,
  apps: [
    app('LA-1', 'VL', ['2026-10-05', '2026-10-06']),
    app('LA-2', 'SL', ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']),
    app('LA-3', 'SL', ['2026-12-10', '2026-12-11'], 'PENDING'),
    app('LA-4', 'FL', ['2026-12-14']),
    app('LA-5', 'SPL', ['2026-12-15']),
    app('LA-6', 'WELLNESS', ['2026-12-16'], 'PENDING'),
    app('LA-7', 'CTO', ['2026-12-17'], 'APPROVED', 4),
    app('LA-8', 'VL', ['2026-12-18'], 'DISAPPROVED'),
    app('LA-9', 'SOLO', ['2026-08-03']),
  ],
  coc: [
    { entryId: 'c1', earnedOn: '2024-03-01', hours: 8, reference: 'Old OT' },
    { entryId: 'c2', earnedOn: '2026-11-07', hours: 12, reference: 'Saturday OT', overtimeHours: 8 },
    { entryId: 'c3', earnedOn: '2026-11-20', hours: -2, reference: 'Correction' },
  ],
  tardiness: [
    { entryId: 't1', month: '2026-09', minutes: 120, remarks: 'before the card date' },
    { entryId: 't2', month: '2026-10', minutes: 240, remarks: '' },
  ],
  ...overrides,
});

describe('credit transaction details', () => {
  it('lists the month-ends credits are earned on', () => {
    expect(monthEndsBetween('2026-09-15', '2026-12-17')).toEqual(['2026-09-30', '2026-10-31', '2026-11-30']);
    expect(monthEndsBetween('2026-09-30', '2026-10-31')).toEqual(['2026-10-31']);
    expect(monthEndsBetween('2026-11-20', '2027-01-05')).toEqual(['2026-11-30', '2026-12-31']);
  });

  it('ends every history at the available figure of the credits table', () => {
    for (const today of ['2026-12-17', '2026-12-31', '2026-09-15']) {
      const input = person();
      const lines = buildCredits(input, today).lines;
      const history = buildHistory(input, today);
      expect(history.map((entry) => entry.code)).toEqual(lines.map((line) => line.code));
      for (const line of lines) {
        const rows = history.find((entry) => entry.code === line.code)?.transactions ?? [];
        expect(rows.at(-1)?.balance ?? 0, `${line.code} on ${today}`).toBeCloseTo(line.available, 3);
      }
    }
  });

  it('shows earnings, leave, late/undertime and sick leave charged to VL', () => {
    const [vl, sl] = buildHistory(person(), '2026-12-17');
    expect(vl?.transactions.map((row) => [row.date, row.earned, row.deducted, row.balance])).toEqual([
      ['2026-09-15', 10, 0, 10],
      ['2026-09-30', 1.25, 0, 11.25],
      ['2026-10-05', 0, 2, 9.25],
      ['2026-10-31', 1.25, 0, 10.5],
      ['2026-10-31', 0, 0.5, 10],
      ['2026-11-30', 1.25, 0, 11.25],
      ['2026-12-10', 0, 1.25, 10],
      ['2026-12-14', 0, 1, 9],
    ]);
    // SL: 1 + 3 × 1.25 = 4.75 earned; LA-2 takes 4, so LA-3 (on hold, 2 days) takes 0.75 from SL, 1.25 from VL.
    expect(sl?.transactions.at(-1)?.balance).toBe(0);
    expect(sl?.transactions.find((row) => row.reference === 'LA-3')?.description).toContain(
      'charged to vacation leave',
    );
    expect(sl?.transactions.find((row) => row.reference === 'LA-3')?.onHold).toBe(true);
  });

  it('shows COC earned, CTO taken, HR deductions and COC that lapsed', () => {
    const cto = buildHistory(person(), '2026-12-17').find((entry) => entry.code === 'CTO');
    expect(cto?.transactions.map((row) => [row.date, row.earned, row.deducted, row.balance])).toEqual([
      ['2024-03-01', 1, 0, 1],
      ['2025-12-31', 0, 1, 0],
      ['2026-11-07', 1.5, 0, 1.5],
      ['2026-11-20', 0, 0.25, 1.25],
      ['2026-12-17', 0, 0.5, 0.75],
    ]);
  });

  it('has nothing for VL and SL before HR enters the leave card, and only CTO and wellness for COS', () => {
    const none = buildHistory(person({ asOf: '' }), '2026-12-17');
    expect(none[0]?.transactions).toEqual([]);
    const cos = buildHistory(person({ employmentType: 'COS' }), '2026-12-17');
    expect(cos.map((entry) => entry.code)).toEqual(['CTO', 'WELLNESS']);
  });
});
