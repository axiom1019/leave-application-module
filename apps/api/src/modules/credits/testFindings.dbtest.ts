/*
 * Careless-user checks found by the Playwright run on 2026-12-17 (same as the GAS app's
 * testFindings.test.ts): each typo or impossible value is refused with a plain message.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CocDto, ImportRowResult } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { file } from '../../testing/creditHelpers';
import { fileAs, signAs, vacation } from '../../testing/leaveHelpers';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

let w: World;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  w = await seedWorld();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('the API refuses careless values', () => {
  it('import: letters for numbers, yes/no, the COC cap and a future as-of', async () => {
    const admin = await w.api('owner');
    const base = { lastName: 'Santos', firstName: 'Maria', division: 'AFD', position: 'Clerk' };
    const rows = [
      {
        ...base,
        email: 'a@dhsud.gov.ph',
        salary: '35,000',
        vlBalance: '12.5',
        slBalance: '10.25',
        asOf: '2026-11-30',
        soloParent: 'no',
      },
      { ...base, email: 'b@dhsud.gov.ph', vlBalance: 'abc', slBalance: '3', asOf: '2026-11-30' },
      { ...base, email: 'c@dhsud.gov.ph', soloParent: 'maybe' },
      { ...base, email: 'd@dhsud.gov.ph', cocHours: '500' },
      { ...base, email: 'e@dhsud.gov.ph', vlBalance: '5', slBalance: '5', asOf: '2027-05-31' },
    ];
    const r = ok<ImportRowResult[]>(await admin.post('/api/import/staff', { apply: false, rows }));
    expect(r.map((x) => x.action)).toEqual(['ADD', 'ERROR', 'ERROR', 'ERROR', 'ERROR']);
    expect(r[1]!.problems.join()).toContain('VL balance is not a number');
    expect(r[2]!.problems.join()).toContain('yes or no');
    expect(r[3]!.problems.join()).toContain('120-hour');
    expect(r[4]!.problems.join()).toContain('future');
  });

  it('leave card: no future or ancient "as of" date', async () => {
    const hr = await w.api('hr');
    const save = (asOf: string) =>
      hr.put(`/api/credits/${w.ids.staff}`, { asOf, vlBalance: 10, slBalance: 8 });
    ok(await save('2026-11-30'));
    expect(err(await save('2027-03-31')).message).toContain('future');
    expect(err(await save('1990-01-31')).message).toContain('years ago');
  });

  it('overtime: at most 16 hours on one day, counting what is already there', async () => {
    const hr = await w.api('hr');
    const ot = (hours: number, reference: string) =>
      hr.post(`/api/credits/${w.ids.staff}/coc`, {
        earnedOn: '2026-11-02',
        hours,
        reference,
        kind: 'OVERTIME',
      });
    expect(err(await ot(30, 'A')).message).toContain('16 hours');
    ok(await ot(10, 'B'));
    expect(err(await ot(8, 'C')).message).toContain('10 hours are already recorded');
  });

  it('Fix: refuses times out of order or in the wrong box, and days to come', async () => {
    const hr = await w.api('hr');
    const fix = (date: string, amIn: string, amOut: string) =>
      hr.put(`/api/attendance/days/${w.ids.staff}/${date}`, {
        amIn,
        amOut,
        pmIn: '12:45',
        pmOut: '16:05',
        reason: 'logbook',
      });
    expect(err(await fix('2026-11-05', '17:00', '08:00')).message).toContain('morning');
    expect(err(await fix('2026-12-20', '07:00', '12:00')).message).toContain('not come yet');
    ok(await fix('2026-11-05', '06:50', '12:03'));
  });

  it('biometric upload leaves out days after today', async () => {
    const hr = await w.api('hr');
    const row = (date: string) => ({
      acNo: '101',
      name: 'Carlo',
      date,
      part: 'AM',
      clockIn: '07:00',
      clockOut: '12:00',
    });
    const r = ok<{ problems: string[] }>(
      await hr.post('/api/attendance/upload', {
        apply: false,
        fileName: 'x.csv',
        rows: [row('2026-11-02'), row('2027-12-15')],
        links: [],
      }),
    );
    expect(r.problems.join()).toContain('after today');
  });

  it('removing COC that filed CTO already uses is refused', async () => {
    const hr = await w.api('hr');
    const list = ok<CocDto[]>(
      await hr.post(`/api/credits/${w.ids.staff}/coc`, {
        earnedOn: '2026-11-02',
        hours: 8,
        reference: 'OT',
        kind: 'EARNED',
      }),
    );
    ok(await file(w, 'staff', 'CTO', ['2026-12-07'], { hours: 8 }));
    expect(err(await hr.del(`/api/credits/coc/${list[0]!.entryId}`)).code).toBe('CONFLICT');
    expect(ok<CocDto[]>(await hr.get(`/api/credits/${w.ids.staff}/coc`))).toHaveLength(1);
  });

  it('7.A and 7.C take numbers that add up', async () => {
    const app = await fileAs(w, 'staff', vacation(['2026-12-07']));
    const id = app.applicationId;
    ok(await signAs(w, 'chief', id, 'FOR_APPROVAL'));
    expect(err(await signAs(w, 'ao', id, 'CERTIFIED', { credits: { vlEarned: 'abc' } })).code).toBe(
      'VALIDATION',
    );
    expect(
      err(
        await signAs(w, 'ao', id, 'CERTIFIED', {
          credits: { vlEarned: '13.75', vlLess: '1', vlBalance: '20' },
        }),
      ).message,
    ).toContain('not 20');
    ok(
      await signAs(w, 'ao', id, 'CERTIFIED', {
        credits: { vlEarned: '13.75', vlLess: '1', vlBalance: '12.75' },
      }),
    );
    expect(err(await signAs(w, 'rd', id, 'APPROVED', { daysWithPay: '7' })).message).toContain(
      '1 working day',
    );
    ok(await signAs(w, 'rd', id, 'APPROVED', { daysWithPay: '1' }));
  });

  it('turns built-in validation messages into plain words', async () => {
    const hr = await w.api('hr');
    const e = err(
      await hr.post(`/api/credits/${w.ids.staff}/coc`, {
        earnedOn: '2026-11-02',
        hours: 500,
        reference: 'X',
        kind: 'EARNED',
      }),
    );
    expect(JSON.stringify(e)).toContain('or less');
  });
});
