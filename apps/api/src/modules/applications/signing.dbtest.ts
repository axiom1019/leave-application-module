/*
 * The signatories, against the real leave_test database. Ported from the GAS app's workflow.test.ts
 * ("signatories", "applicant e-signature" and "Chief Administrative Officer recommends too"), same
 * test names, with the printout checks.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationDetail } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { sendMail } from '../notify/mail.service';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { formAs, fileAs, getAs, setSetting, signAs, vacation } from '../../testing/leaveHelpers';
import { memoryStorage } from '../../testing/memoryStorage';

const SIG = 'iVBORw0KGgoSIGNATURE'.padEnd(200, 'A');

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

const appPath = (id: string, action = '') => `/api/applications/${id}${action}`;

describe('signatories', () => {
  it('runs the full flow: Division Chief, Supervising AO, RD, then HR files it', async () => {
    const { applicationId } = await fileAs(w, 'staff');

    // Out of turn: the RD can't sign before the Division Chief.
    const rd = await w.api('rd');
    const early = await rd.post(appPath(applicationId, '/sign'), {
      version: 1,
      method: 'PAPER',
      decision: 'APPROVED',
    });
    expect(err(early).code).toBe('NOT_FOUND');
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    const credits = { asOf: '2026-11-30', vlEarned: '15', vlLess: '3', vlBalance: '12' };
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED', { credits }));
    const done = ok<ApplicationDetail>(
      await signAs(w, 'rd', applicationId, 'APPROVED', { daysWithPay: '3' }),
    );
    expect(done.status).toBe('FOR_FILING');
    expect(done.can.withdraw).toBe(true);
    expect(done.steps[1]?.signature?.credits?.vlBalance).toBe('12');
    expect(done.steps[2]?.signature?.daysWithPay).toBe('3');

    const hr = await w.api('hr');
    const filed = ok<ApplicationDetail>(await hr.post(appPath(applicationId, '/file'), {}));
    expect(filed.status).toBe('APPROVED');
    expect([...memoryStorage.stored.keys()].some((k) => k.startsWith('pdf-'))).toBe(true);
    const saved = await prisma.application.findUniqueOrThrow({ where: { id: applicationId } });
    expect(saved.pdfFileId).toMatch(/^pdf-/);

    const html = (await formAs(w, 'staff', applicationId)).html;
    expect(html).toContain('APPLICATION FOR LEAVE');
    expect(html).toContain('RAMON S. MENDOZA');
  });

  it("sends a Division Chief's own leave straight to the Supervising AO and the RD, with no 7.B", async () => {
    const app = await fileAs(w, 'chief');
    expect(app.steps.map((s) => s.section)).toEqual(['7A', '7C']);
    expect(app.waitingFor).toContain('Ana S. Garcia');
    ok(await signAs(w, 'ao', app.applicationId, 'CERTIFIED'));
    ok(await signAs(w, 'rd', app.applicationId, 'APPROVED'));
    // Staff in the same division still go through their chief first.
    expect((await fileAs(w, 'staff')).steps.map((s) => s.section)).toEqual(['7B', '7A', '7C']);
  });

  it('ends as disapproved when the RD disapproves', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    ok(await signAs(w, 'chief', applicationId, 'FOR_DISAPPROVAL', { reason: 'Deadline' }));
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    ok(await signAs(w, 'rd', applicationId, 'DISAPPROVED', { reason: 'Exigency of the service' }));
    const hr = await w.api('hr');
    expect(ok(await hr.post(appPath(applicationId, '/file'), {})).status).toBe('DISAPPROVED');
  });

  it('refuses a decision that does not belong to the section', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    expect(err(await signAs(w, 'chief', applicationId, 'APPROVED')).code).toBe('VALIDATION');
  });

  it('refuses a signature on a version the signer did not review', async () => {
    const { applicationId, version } = await fileAs(w, 'staff');
    const chief = await w.api('chief');
    ok(
      await chief.post(appPath(applicationId, '/sign'), {
        version,
        method: 'PAPER',
        decision: 'FOR_APPROVAL',
      }),
    );
    const ao = await w.api('ao');
    const stale = await ao.post(appPath(applicationId, '/sign'), {
      version,
      method: 'PAPER',
      decision: 'CERTIFIED',
    });
    expect(err(stale).code).toBe('STALE_VERSION');
  });

  it("sends a Division Chief's own leave past the chief step, straight on to the AO and the RD", async () => {
    const { applicationId } = await fileAs(w, 'chief');
    const app = await getAs(w, 'chief', applicationId);
    expect(app.can.sign).toBe(false);
    expect(app.steps.map((s) => s.signatory)).toEqual(['SUPERVISING_AO', 'REGIONAL_DIRECTOR']);
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    ok(await signAs(w, 'rd', applicationId, 'APPROVED'));
    expect((await getAs(w, 'chief', applicationId)).status).toBe('FOR_FILING');
  });

  it('skips the chief step for a division with no chief, such as Legal', async () => {
    const owner = await w.api('owner');
    const legal = ok<{ code: string; divisionId: string; noChief: boolean }[]>(
      await owner.get('/api/divisions'),
    ).find((d) => d.code === 'LEGAL');
    expect(legal?.noChief).toBe(true);
    const staff = ok<{ email: string; employeeId: string }[]>(await owner.get('/api/employees')).find(
      (e) => e.email === 'staff@dhsud.gov.ph',
    );
    ok(await owner.put(`/api/employees/${staff?.employeeId}`, { ...staff, divisionId: legal?.divisionId }));
    const { applicationId } = await fileAs(w, 'staff');
    const app = await getAs(w, 'staff', applicationId);
    expect(app.steps.map((s) => s.signatory)).toEqual(['SUPERVISING_AO', 'REGIONAL_DIRECTOR']);
  });

  it('never lets the applicant sign their own application', async () => {
    const { applicationId } = await fileAs(w, 'rd');
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    const app = await getAs(w, 'rd', applicationId);
    expect(app.steps.at(-1)?.signatory).toBe('SUPERVISING_AO');
    expect(app.can.sign).toBe(false);
  });

  it('lets a signer withdraw only until the next signatory acts', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    const chief = await w.api('chief');
    const back = ok<ApplicationDetail>(await chief.post(appPath(applicationId, '/withdraw')));
    expect(back.steps[0]?.state).toBe('CURRENT');
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    expect(err(await chief.post(appPath(applicationId, '/withdraw'))).code).toBe('FORBIDDEN');
  });

  it('lets the OIC sign only on the dates they are assigned', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    const hr = await w.api('hr');
    const tooEarly = { employeeId: w.ids.oic, startDate: '2026-12-01', endDate: '2026-12-03' };
    expect(err(await hr.post('/api/oic', tooEarly)).code).toBe('FORBIDDEN');
    const rd = await w.api('rd');
    ok(await rd.post('/api/oic', { employeeId: w.ids.oic, startDate: '2026-12-02', endDate: '2026-12-03' }));
    const oic = await w.api('oic');
    expect(err(await oic.get(appPath(applicationId))).code).toBe('NOT_FOUND');
    vi.setSystemTime(NOW + 24 * 3600 * 1000); // Dec 2
    expect(ok(await oic.get('/api/auth/me')).me.isOicToday).toBe(true);
    const signed = ok<ApplicationDetail>(
      await signAs(w, 'oic', applicationId, 'APPROVED', { daysWithPay: '3' }),
    );
    expect(signed.steps[2]?.signature?.signerTitle).toBe('For the Regional Director');
  });

  it('does not let a chief approve as OIC an application they already signed as its Division Chief', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    const rd = await w.api('rd');
    ok(
      await rd.post('/api/oic', { employeeId: w.ids.chief, startDate: '2026-12-01', endDate: '2026-12-03' }),
    );
    expect((await getAs(w, 'staff', applicationId)).waitingFor).toBe('Regional Director (Ramon S. Mendoza)');
    const twice = err(await signAs(w, 'chief', applicationId, 'APPROVED', { daysWithPay: '3' }));
    expect(twice.code).toBe('FORBIDDEN');
    ok(await signAs(w, 'rd', applicationId, 'APPROVED', { daysWithPay: '3' }));
  });

  it('gives leave filed in the OIC term to the OIC, even if named later and after the term ends', async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 16, 1)); // Dec 16, 9 AM Manila
    const { applicationId } = await fileAs(w, 'staff', vacation(['2026-12-21', '2026-12-22']));
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    expect((await getAs(w, 'staff', applicationId)).waitingFor).toContain('Mendoza');
    vi.mocked(sendMail).mockClear();
    const rd = await w.api('rd');
    ok(await rd.post('/api/oic', { employeeId: w.ids.oic, startDate: '2026-12-14', endDate: '2026-12-17' }));
    const oicEmail = (await prisma.employee.findUniqueOrThrow({ where: { id: w.ids.oic } })).email;
    expect(vi.mocked(sendMail).mock.calls.map(([to]) => to)).toEqual([oicEmail]);
    const now = await getAs(w, 'staff', applicationId);
    expect(now.waitingFor).toContain('Lim');
    expect(now.waitingFor).not.toContain('Mendoza');
    const html = (await formAs(w, 'staff', applicationId)).html;
    expect(html).toContain('For the Regional Director,');
    expect(html).toContain('(Officer-In-Charge)');
    expect(
      ok<{ applicationId: string }[]>(await rd.get('/api/applications/inbox')).map((a) => a.applicationId),
    ).not.toContain(applicationId);
    expect(err(await rd.get(appPath(applicationId))).code).toBe('NOT_FOUND');
    const oic = await w.api('oic');
    expect(
      ok<{ applicationId: string }[]>(await oic.get('/api/applications/inbox')).map((a) => a.applicationId),
    ).toContain(applicationId);
    vi.setSystemTime(Date.UTC(2026, 11, 18, 1)); // Dec 18: the term is over, but it was filed in it
    expect((await getAs(w, 'staff', applicationId)).waitingFor).toContain('Lim');
  });

  it('gives leave filed before the OIC term to the OIC during the term, and back to the RD after', async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 10, 1)); // Dec 10
    const { applicationId } = await fileAs(w, 'staff', vacation(['2026-12-21']));
    ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
    const rd = await w.api('rd');
    ok(await rd.post('/api/oic', { employeeId: w.ids.oic, startDate: '2026-12-14', endDate: '2026-12-17' }));
    expect((await getAs(w, 'staff', applicationId)).waitingFor).toContain('Mendoza');
    vi.setSystemTime(Date.UTC(2026, 11, 15, 1)); // Dec 15: in the term
    expect((await getAs(w, 'staff', applicationId)).waitingFor).toContain('Lim');
    vi.setSystemTime(Date.UTC(2026, 11, 18, 1)); // Dec 18: after the term
    expect((await getAs(w, 'staff', applicationId)).waitingFor).toContain('Mendoza');
  });

  it('e-signs only when switched on and a specimen signature is on file, and adds the record page', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    const chief = await w.api('chief');
    const v = (await getAs(w, 'chief', applicationId)).version;
    const esign = { version: v, method: 'ESIGN', decision: 'FOR_APPROVAL' };
    const off = err(await chief.post(appPath(applicationId, '/sign'), esign));
    expect(off).toMatchObject({ code: 'FORBIDDEN', message: 'E-signing is not switched on yet.' });
    ok(await setSetting(w, { esignEnabled: true }));
    const noSpecimen = err(await chief.post(appPath(applicationId, '/sign'), esign));
    expect(noSpecimen).toMatchObject({
      code: 'VALIDATION',
      message: 'Upload your specimen signature first (My signature).',
    });
    ok(await chief.put('/api/signatures/me', { pngBase64: SIG }));
    const noReason = err(
      await chief.post(appPath(applicationId, '/sign'), { ...esign, decision: 'FOR_DISAPPROVAL' }),
    );
    expect(noReason.message).toBe('Give the reason for disapproval.');
    const signed = ok<ApplicationDetail>(await chief.post(appPath(applicationId, '/sign'), esign));
    expect(signed.steps[0]?.signature?.method).toBe('ESIGN');
    const html = (await formAs(w, 'chief', applicationId)).html;
    expect(html).toContain('ELECTRONIC SIGNATURE RECORD');
    expect(html).toContain('Electronically signed');
  });

  it('follows a changed signatory order for new applications only', async () => {
    const first = await fileAs(w, 'staff', vacation(['2026-12-07']));
    const owner = await w.api('owner');
    const s = ok(await owner.get('/api/settings'));
    const flow = [
      { signatory: 'SUPERVISING_AO', section: '7A' },
      { signatory: 'DIVISION_CHIEF', section: '7B' },
      { signatory: 'REGIONAL_DIRECTOR', section: '7C' },
    ];
    ok(await owner.put('/api/settings', { ...s, signatoryFlow: flow }));
    const second = await fileAs(w, 'staff', vacation(['2026-12-14']));
    expect(first.steps[0]?.signatory).toBe('DIVISION_CHIEF');
    expect((await getAs(w, 'staff', first.applicationId)).steps[0]?.signatory).toBe('DIVISION_CHIEF');
    expect(second.steps[0]?.signatory).toBe('SUPERVISING_AO');
    const twice = [s.signatoryFlow[0], s.signatoryFlow[0], s.signatoryFlow[2]];
    expect(err(await owner.put('/api/settings', { ...s, signatoryFlow: twice })).code).toBe('VALIDATION');
  });

  it('shows signatories only what waits for them, and hides other applications', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    const ao = await w.api('ao');
    expect(ok(await ao.get('/api/applications/inbox'))).toHaveLength(0);
    expect(err(await ao.get(appPath(applicationId))).code).toBe('NOT_FOUND');
    const chief = await w.api('chief');
    const inbox = ok<{ applicationId: string }[]>(await chief.get('/api/applications/inbox'));
    expect(inbox.map((a) => a.applicationId)).toEqual([applicationId]);
    expect(ok(await chief.get('/api/auth/me')).me.inboxCount).toBe(1);
    const cos = await w.api('cos');
    expect(err(await cos.get('/api/applications')).code).toBe('FORBIDDEN');
  });

  it('lets the applicant cancel only before anyone signs', async () => {
    const a = await fileAs(w, 'staff', vacation(['2026-12-07']));
    const staff = await w.api('staff');
    expect(ok(await staff.post(appPath(a.applicationId, '/cancel'))).status).toBe('CANCELLED');
    // The dates are free again.
    const b = await fileAs(w, 'staff', vacation(['2026-12-07']));
    ok(await signAs(w, 'chief', b.applicationId, 'FOR_APPROVAL'));
    expect(err(await staff.post(appPath(b.applicationId, '/cancel'))).code).toBe('CONFLICT');
  });
});

describe('applicant e-signature', () => {
  it('lets any employee save an e-signature and prints it as the applicant signature on their form', async () => {
    const app = await fileAs(w, 'staff');
    const staff = await w.api('staff');
    expect((await formAs(w, 'staff', app.applicationId)).html).not.toContain(SIG);
    ok(await staff.put('/api/signatures/me', { pngBase64: SIG }));
    expect(ok<{ pngBase64: string | null }>(await staff.get('/api/signatures/me')).pngBase64).toBe(SIG);
    expect((await formAs(w, 'staff', app.applicationId)).html).toContain(SIG);
    expect(err(await staff.put('/api/signatures/me', { pngBase64: 'not base64!' })).code).toBe('VALIDATION');
  });

  it('shows the form only to people who may see the application', async () => {
    const app = await fileAs(w, 'staff');
    const cos = await w.api('cos');
    expect(err(await cos.get(appPath(app.applicationId, '/form'))).code).toBe('NOT_FOUND');
    const pdf = await (await w.api('staff')).get(appPath(app.applicationId, '/pdf'));
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
  });
});

describe('Chief Administrative Officer recommends too', () => {
  it('adds a CAO 7.B step after the AO and before the RD, and prints it beside the Immediate Supervisor', async () => {
    const owner = await w.api('owner');
    const people = ok<{ email: string; employeeId: string }[]>(await owner.get('/api/employees'));
    const hrRecord = people.find((e) => e.email === 'hr@dhsud.gov.ph');
    ok(
      await owner.put(`/api/employees/${hrRecord?.employeeId}`, {
        ...hrRecord,
        position: 'OIC, CAO',
        roles: ['LEAVE_REGULAR', 'CAO'],
      }),
    );
    const app = await fileAs(w, 'staff');
    expect(app.steps.map((s) => `${s.signatory}:${s.section}`)).toEqual([
      'DIVISION_CHIEF:7B',
      'SUPERVISING_AO:7A',
      'CAO:7B',
      'REGIONAL_DIRECTOR:7C',
    ]);
    ok(await signAs(w, 'chief', app.applicationId, 'FOR_APPROVAL'));
    ok(await signAs(w, 'ao', app.applicationId, 'CERTIFIED'));
    const cao = ok<ApplicationDetail>(await signAs(w, 'hr', app.applicationId, 'FOR_APPROVAL'));
    expect(cao.steps[2]?.signature?.signerTitle).toBe('OIC, CAO');
    ok(await signAs(w, 'rd', app.applicationId, 'APPROVED'));
    const html = (await formAs(w, 'staff', app.applicationId)).html;
    expect(html).toContain('HAZEL S. REYES');
    expect(html).toContain('OIC, CAO');
    expect(html).toContain('JUAN S. DELA CRUZ');
    // The CAO's own leave, and leave filed with the setting off, have no CAO step.
    expect((await fileAs(w, 'hr')).steps.some((s) => s.signatory === 'CAO')).toBe(false);
    ok(await setSetting(w, { caoRecommends: false }));
    expect(
      (await fileAs(w, 'chief', vacation(['2026-12-21']))).steps.some((s) => s.signatory === 'CAO'),
    ).toBe(false);
  });
});
