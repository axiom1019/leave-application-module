/*
 * Leave balances against the real leave_test database, ported from the GAS app's credits.test.ts (same
 * test names): who gets which credits, VL/SL earning, wellness and solo parent allowances, who may see
 * and change credits, the wellness form and the 7.A prefill. Importing staff is left for Phase 7.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreditsDto } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { approve, creditsOf, file, lineOf, saveCredits, setPerson } from '../../testing/creditHelpers';
import { formAs, getAs, setSetting, signAs } from '../../testing/leaveHelpers';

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

const codes = (credits: CreditsDto) => credits.lines.map((line) => line.code);

describe('leave credits', () => {
  it('gives COS staff only CTO and Wellness Leave, and regular staff those plus CSC leave', async () => {
    const refused = err(await file(w, 'cos', 'VL', ['2026-12-07'], { location: 'PH' }));
    expect(refused.message).toContain('CTO or Wellness');
    expect(codes(await creditsOf(w, 'cos'))).toEqual(['CTO', 'WELLNESS']);
    expect(codes(await creditsOf(w, 'staff'))).toEqual(['VL', 'SL', 'FL', 'SPL', 'WELLNESS', 'CTO']);
  });

  it('allows 5 days of wellness leave a year, counting leave on hold', async () => {
    ok(await file(w, 'cos', 'WELLNESS', ['2026-12-07', '2026-12-08', '2026-12-09']));
    const e = err(await file(w, 'cos', 'WELLNESS', ['2026-12-14', '2026-12-15', '2026-12-16']));
    expect(e.message).toBe(
      'You have 2 days of Wellness Leave left, after 3 on hold in other applications. This application needs 3.',
    );
    ok(await file(w, 'cos', 'WELLNESS', ['2026-12-14', '2026-12-15']));
    // Next year starts again at 5.
    ok(
      await file(w, 'cos', 'WELLNESS', [
        '2027-01-04',
        '2027-01-05',
        '2027-01-06',
        '2027-01-07',
        '2027-01-08',
      ]),
    );
  });

  it('adds 1.25 days of VL and SL a month to the leave card balance and deducts approved leave', async () => {
    // Today is 2026-12-01.
    const all = await saveCredits(w, 'staff', '2026-09-30', 10, 8);
    const mine = all.find((entry) => entry.employeeId === w.ids.staff) as CreditsDto;
    expect(lineOf(mine, 'VL').earned).toBe(12.5);
    const a = ok(await file(w, 'staff', 'VL', ['2026-12-07', '2026-12-08'], { location: 'PH' }));
    let vl = lineOf(await creditsOf(w, 'staff'), 'VL');
    expect([vl.onHold, vl.available]).toEqual([2, 10.5]);
    await approve(w, a.applicationId);
    vl = lineOf(await creditsOf(w, 'staff'), 'VL');
    expect([vl.used, vl.onHold, vl.available]).toEqual([2, 0, 10.5]);
    const spl = err(
      await file(w, 'staff', 'SPL', ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], {
        location: 'PH',
      }),
    );
    expect(spl.message).toContain('3 days of Special Privilege Leave');
  });

  it('shows everyone’s credits only to HR, admins and the Supervising AO', async () => {
    const staff = await w.api('staff');
    expect(err(await staff.get('/api/credits')).code).toBe('FORBIDDEN');
    const ao = await w.api('ao');
    expect(ok<CreditsDto[]>(await ao.get('/api/credits')).length).toBeGreaterThan(5);
  });
});

describe('who manages credits', () => {
  it('lets HR and the administrator change credits, and the Supervising AO only look', async () => {
    const input = { asOf: '2026-10-31', vlBalance: 10, slBalance: 12 };
    const coc = { earnedOn: '2026-11-02', hours: 8, reference: 'OT-1' };
    const ao = await w.api('ao');
    expect(ok<CreditsDto[]>(await ao.get('/api/credits')).length).toBeGreaterThan(0);
    expect(err(await ao.put(`/api/credits/${w.ids.staff}`, input)).code).toBe('FORBIDDEN');
    expect(err(await ao.post(`/api/credits/${w.ids.cos}/coc`, coc)).code).toBe('FORBIDDEN');
    const hr = await w.api('hr');
    ok(await hr.put(`/api/credits/${w.ids.staff}`, input));
    const owner = await w.api('owner');
    ok(await owner.post(`/api/credits/${w.ids.cos}/coc`, coc));
    const staff = await w.api('staff');
    expect(err(await staff.get('/api/credits')).code).toBe('FORBIDDEN');
    // Every change is in the audit log.
    const actions = (await prisma.auditLog.findMany()).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(['SAVE_CREDITS', 'ADD_COC']));
  });
});

describe('wellness leave form', () => {
  it('prints wellness leave on FORM-ASHRDD-031 with the purpose and, once certified, the days left', async () => {
    const app = ok(
      await file(w, 'cos', 'WELLNESS', ['2026-12-07', '2026-12-08'], { purpose: 'Rest and recovery' }),
    );
    const before = await formAs(w, 'cos', app.applicationId);
    expect(before.fileName).toContain('Wellness Leave Application');
    expect(before.html).toContain('FORM-ASHRDD-031');
    expect(before.html).toContain('Rest and recovery');
    expect(before.html).toContain('2 days');
    expect(before.html).not.toContain('APPLICATION FOR LEAVE');
    expect(before.html).not.toContain('3 days');
    // The Supervising AO certifies: the form now shows 3 days left.
    ok(await signAs(w, 'chief', app.applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', app.applicationId, 'CERTIFIED'));
    expect((await formAs(w, 'cos', app.applicationId)).html).toContain('3 days');
  });

  it('asks for the purpose of wellness leave', async () => {
    // The form check names the field (the GAS app put it in the message).
    const e = err(await file(w, 'cos', 'WELLNESS', ['2026-12-07'], {}));
    expect(e.fields?.map((field) => `${field.path} ${field.message}`).join()).toContain('purpose');
  });
});

describe('solo parent leave', () => {
  it('is only for staff HR marks as solo parents, 7 days a year', async () => {
    expect(err(await file(w, 'staff', 'SOLO', ['2026-12-07'])).message).toContain('solo parents');
    expect(codes(await creditsOf(w, 'staff'))).not.toContain('SOLO');
    await setPerson(w, 'staff', { soloParent: true });
    expect(lineOf(await creditsOf(w, 'staff'), 'SOLO').available).toBe(7);
    ok(
      await file(w, 'staff', 'SOLO', ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']),
    );
    const e = err(await file(w, 'staff', 'SOLO', ['2026-12-14', '2026-12-15', '2026-12-16']));
    expect(e.message).toContain('2 days of Solo Parent Leave left');
  });
});

describe('the 7.A credits prefill', () => {
  it('shows the signer and HR the VL and SL figures when leave credits are tracked', async () => {
    await saveCredits(w, 'staff', '2026-09-30', 10, 8);
    const a = ok(await file(w, 'staff', 'VL', ['2026-12-07', '2026-12-08'], { location: 'PH' }));
    ok(await signAs(w, 'chief', a.applicationId, 'FOR_APPROVAL'));
    // On the leave card (the default), HR writes the figures by hand.
    expect((await getAs(w, 'ao', a.applicationId)).creditsPrefill).toBeNull();
    ok(await setSetting(w, { leaveCreditsMode: 'TRACKED' }));
    const prefill = {
      asOf: '2026-12-01',
      vlEarned: '12.5',
      vlLess: '2',
      vlBalance: '10.5',
      slEarned: '10.5',
      slLess: '0',
      slBalance: '10.5',
    };
    expect((await getAs(w, 'ao', a.applicationId)).creditsPrefill).toEqual(prefill);
    expect((await getAs(w, 'hr', a.applicationId)).creditsPrefill).toEqual(prefill);
    // The applicant does not get it, and nobody does once 7.A is signed.
    expect((await getAs(w, 'staff', a.applicationId)).creditsPrefill).toBeNull();
    ok(await signAs(w, 'ao', a.applicationId, 'CERTIFIED'));
    expect((await getAs(w, 'hr', a.applicationId)).creditsPrefill).toBeNull();
  });

  it('checks wellness leave left in either leave credits mode', async () => {
    ok(await setSetting(w, { leaveCreditsMode: 'TRACKED' }));
    ok(await file(w, 'staff', 'WELLNESS', ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']));
    const e = err(await file(w, 'staff', 'WELLNESS', ['2026-12-14', '2026-12-15']));
    expect(e.message).toContain('1 day of Wellness Leave left');
  });
});

describe('import staff and credits', () => {
  it.todo('previews without saving, then adds and updates people with their balances (Phase 7)');
  it.todo('is only for HR and administrators (Phase 7)');
});
