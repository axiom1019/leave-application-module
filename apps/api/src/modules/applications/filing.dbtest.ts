/*
 * Filing, emails and the Regional Director's own leave, against the real leave_test database. Ported
 * from the GAS app's workflow.test.ts (same test names); the last block checks the row locks.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationDetail } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, PEOPLE, seedWorld, type World } from '../../testing/dbFixtures';
import { creditsOf, lineOf, saveCredits } from '../../testing/creditHelpers';
import { fileAs, key, setSetting, signAs, vacation } from '../../testing/leaveHelpers';
import { sendMail } from '../notify/mail.service';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

let w: World;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  vi.mocked(sendMail).mockClear();
  w = await seedWorld();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

const sent = () => vi.mocked(sendMail).mock.calls.map(([to, subject, body]) => ({ to, subject, body }));

describe('filing', () => {
  it('files a leave, counts working days without weekends and holidays, and numbers it', async () => {
    const owner = await w.api('owner');
    ok(await owner.post('/api/holidays', { date: '2026-12-08', name: 'Feast of the Immaculate Conception' }));
    const app = await fileAs(
      w,
      'staff',
      vacation(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']),
    );
    expect(app.applicationId).toBe('LA-2026-0001');
    expect(app.workingDays).toBe(2); // Fri 4 and Mon 7; Sat, Sun and the holiday are left out
    expect(app.inclusiveDates).toBe('Dec 4–8, 2026');
    expect(app.status).toBe('PENDING');
    expect(app.waitingFor).toContain('Juan S. Dela Cruz');
    expect(app.office).toBe('Technical Services Division');
    expect((await fileAs(w, 'chief', vacation(['2026-12-10']))).applicationId).toBe('LA-2026-0002');
  });

  it('returns the same application when a submission is retried', async () => {
    const staff = await w.api('staff');
    const k = key();
    const a = ok(
      await staff.post('/api/applications', { idempotencyKey: k, form: vacation(['2026-12-07']) }),
    );
    const b = ok(
      await staff.post('/api/applications', { idempotencyKey: k, form: vacation(['2026-12-07']) }),
    );
    expect(b.applicationId).toBe(a.applicationId);
    expect(ok(await staff.get('/api/applications/mine'))).toHaveLength(1);
  });

  it('refuses dates that overlap an open application', async () => {
    await fileAs(w, 'staff', vacation(['2026-12-07', '2026-12-08']));
    const staff = await w.api('staff');
    const e = err(
      await staff.post('/api/applications', { idempotencyKey: key(), form: vacation(['2026-12-08']) }),
    );
    expect(e.code).toBe('CONFLICT');
    expect(e.message).toBe('You already have leave application LA-2026-0001 covering some of these dates.');
  });

  it('validates the details the form needs for the chosen type', async () => {
    const staff = await w.api('staff');
    const form = { leaveType: 'SL', details: {}, dates: ['2026-12-07'], commutation: 'NOT_REQUESTED' };
    const e = err(await staff.post('/api/applications', { idempotencyKey: key(), form }));
    expect(e.code).toBe('VALIDATION');
  });

  it('keeps only the 6.B details that belong to the type', async () => {
    const staff = await w.api('staff');
    const form = {
      leaveType: 'SL',
      details: { sick: 'OUTPATIENT', illness: 'Flu', location: 'ABROAD', locationText: 'Japan' },
      dates: ['2026-12-07'],
      commutation: 'NOT_REQUESTED',
    };
    const app = ok(await staff.post('/api/applications', { idempotencyKey: key(), form }));
    expect(app.details).toEqual({ sick: 'OUTPATIENT', illness: 'Flu' });
  });

  it('limits filing to the pilot division when one is set', async () => {
    ok(await setSetting(w, { pilotDivisionIds: [w.divisionIds.get('ORD')] }));
    const staff = await w.api('staff');
    const e = err(
      await staff.post('/api/applications', { idempotencyKey: key(), form: vacation(['2026-12-07']) }),
    );
    expect(e.code).toBe('FORBIDDEN');
    const me = ok(await staff.get('/api/auth/me')).me;
    expect(me.canFile).toBe(false);
  });

  it('refuses dates that are all days off or holidays', async () => {
    const staff = await w.api('staff');
    const e = err(
      await staff.post('/api/applications', {
        idempotencyKey: key(),
        form: vacation(['2026-12-05', '2026-12-06']),
      }),
    );
    expect(e.message).toBe('The dates you picked are all days off or holidays.');
  });

  it('caps CTO hours at the working days picked', async () => {
    const staff = await w.api('staff');
    const form = {
      leaveType: 'CTO',
      details: { hours: 16 },
      dates: ['2026-12-07'],
      commutation: 'NOT_REQUESTED',
    };
    const e = err(await staff.post('/api/applications', { idempotencyKey: key(), form }));
    expect(e.message).toBe('16 hours is more than the 1 working day you picked (8 hours).');
  });

  it('allows special privilege leave only for dates in the year it is filed', async () => {
    const staff = await w.api('staff');
    const form = { ...vacation(['2027-01-04']), leaveType: 'SPL' };
    const e = err(await staff.post('/api/applications', { idempotencyKey: key(), form }));
    expect(e.message).toBe(
      'Special privilege leave can only be filed for dates in 2026, the year you file it.',
    );
  });

  it('lets contract of service staff file CTO or wellness leave only', async () => {
    const cos = await w.api('cos');
    const e = err(
      await cos.post('/api/applications', { idempotencyKey: key(), form: vacation(['2026-12-07']) }),
    );
    expect(e.message).toBe('Contract of service staff can file CTO or Wellness Leave only.');
  });
});

describe('privacy in emails', () => {
  it('never puts the type of leave or illness in an email, and personal addresses get only status and link', async () => {
    const form = {
      leaveType: 'WELLNESS' as const,
      details: { purpose: 'Rest' },
      dates: ['2026-12-07'],
      commutation: 'NOT_REQUESTED' as const,
    };
    const app = await fileAs(w, 'cos', form);
    ok(await signAs(w, 'chief', app.applicationId, 'FOR_APPROVAL'));
    const mails = sent();
    expect(mails.length).toBeGreaterThan(2);
    for (const m of mails) {
      expect(`${m.subject}\n${m.body}`).not.toMatch(/sick|dengue|hospital|wellness/i);
      expect(m.body).toContain('Open the Online Application for Leave: http://localhost:5174');
    }
    const toCos = mails.filter((m) => m.to === PEOPLE.cos);
    expect(toCos.length).toBeGreaterThan(0);
    for (const m of toCos) {
      expect(m.body).not.toContain(app.applicationId);
      expect(m.body).not.toContain('Torres');
    }
    const toChief = mails.find((m) => m.to === PEOPLE.chief);
    expect(toChief?.subject).toBe(`For your signature: leave application ${app.applicationId}`);
  });

  it('never fails the action when an email cannot be sent', async () => {
    vi.mocked(sendMail).mockRejectedValue(new Error('Gmail is down'));
    const app = await fileAs(w, 'staff');
    expect(app.status).toBe('PENDING');
    vi.mocked(sendMail).mockResolvedValue(undefined);
  });
});

describe("the Regional Director's own leave", () => {
  it('goes to the Supervising AO, then HR forwards it to Central Office and records the decision', async () => {
    const a = await fileAs(w, 'rd');
    expect(a.steps.map((s) => s.signatory)).toEqual(['SUPERVISING_AO']);
    expect(ok(await signAs(w, 'ao', a.applicationId, 'CERTIFIED')).status).toBe('FOR_FILING');
    const hr = await w.api('hr');
    const fwd = ok<ApplicationDetail>(await hr.post(`/api/applications/${a.applicationId}/file`, {}));
    expect(fwd.status).toBe('FORWARDED');
    expect(fwd.can.centralOffice).toBe(true);
    const path = `/api/applications/${a.applicationId}/central-office`;
    const done = ok<ApplicationDetail>(await hr.post(path, { decision: 'APPROVED', remarks: 'CO ref 123' }));
    expect(done.status).toBe('APPROVED');
    expect(done.hrRemarks).toBe('CO ref 123');
    expect(err(await hr.post(path, { decision: 'APPROVED' })).code).toBe('CONFLICT');
  });

  it('keeps forwarded leave on hold and deducts it once Central Office approves', async () => {
    await saveCredits(w, 'rd', '2026-11-30', 10, 10);
    const a = await fileAs(w, 'rd', vacation(['2026-12-07', '2026-12-08']));
    ok(await signAs(w, 'ao', a.applicationId, 'CERTIFIED'));
    const hr = await w.api('hr');
    ok(await hr.post(`/api/applications/${a.applicationId}/file`, {}));
    let vl = lineOf(await creditsOf(w, 'rd'), 'VL');
    expect([vl.used, vl.onHold]).toEqual([0, 2]);
    ok(await hr.post(`/api/applications/${a.applicationId}/central-office`, { decision: 'APPROVED' }));
    vl = lineOf(await creditsOf(w, 'rd'), 'VL');
    expect([vl.used, vl.onHold, vl.available]).toEqual([2, 0, 8]);
  });

  it('home visit leave is for the Regional Director only', async () => {
    const home = {
      leaveType: 'HOME' as const,
      details: {},
      dates: ['2026-12-14'],
      commutation: 'NOT_REQUESTED' as const,
    };
    expect((await fileAs(w, 'rd', home)).leaveType).toBe('HOME');
    const staff = await w.api('staff');
    const e = err(await staff.post('/api/applications', { idempotencyKey: key(), form: home }));
    expect(e.message).toContain('Regional Director');
  });
});

describe('row locks (PostgreSQL)', () => {
  it('gives two people filing at the same moment different numbers', async () => {
    const [a, b] = await Promise.all([
      fileAs(w, 'staff', vacation(['2026-12-07'])),
      fileAs(w, 'chief', vacation(['2026-12-07'])),
    ]);
    expect([a.applicationId, b.applicationId].sort()).toEqual(['LA-2026-0001', 'LA-2026-0002']);
  });

  it('files once when the same request arrives twice at the same moment', async () => {
    const staff = await w.api('staff');
    const body = { idempotencyKey: key(), form: vacation(['2026-12-07']) };
    const [a, b] = await Promise.all([
      staff.post('/api/applications', body),
      staff.post('/api/applications', body),
    ]);
    expect(ok(a).applicationId).toBe(ok(b).applicationId);
    expect(await prisma.application.count()).toBe(1);
  });

  it('refuses the second of two overlapping filings sent at the same moment', async () => {
    const staff = await w.api('staff');
    const send = () =>
      staff.post('/api/applications', { idempotencyKey: key(), form: vacation(['2026-12-07']) });
    const results = await Promise.all([send(), send()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('lets only one of two signatories acting at once sign the same step', async () => {
    const app = await fileAs(w, 'staff');
    const chief = await w.api('chief');
    const body = { version: app.version, method: 'PAPER', decision: 'FOR_APPROVAL' };
    const path = `/api/applications/${app.applicationId}/sign`;
    const results = await Promise.all([chief.post(path, body), chief.post(path, body)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.signature.count()).toBe(1);
  });

  it('writes an audit entry for every change', async () => {
    const app = await fileAs(w, 'staff');
    ok(await signAs(w, 'chief', app.applicationId, 'FOR_APPROVAL'));
    const actions = await prisma.auditLog.findMany({
      where: { entityId: app.applicationId },
      orderBy: { at: 'asc' },
    });
    expect(actions.map((a) => a.action)).toEqual(['FILE_LEAVE', 'SIGN_PAPER']);
  });
});
