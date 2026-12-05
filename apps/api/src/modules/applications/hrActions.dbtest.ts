/*
 * HR's work on paper forms: recording a hand signature already on the form, filing, and the rule that
 * HR never acts on their own application. Runs against the real leave_test database.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationDetail } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { fileAs, getAs, signAs } from '../../testing/leaveHelpers';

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

describe('HR actions on paper forms', () => {
  it('records a hand signature for the one person who can sign, or the one HR names', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    const hr = await w.api('hr');
    const v1 = (await getAs(w, 'hr', applicationId)).version;
    const chiefSigned = ok<ApplicationDetail>(
      await hr.post(appPath(applicationId, '/paper-signature'), { version: v1, decision: 'FOR_APPROVAL' }),
    );
    expect(chiefSigned.steps[0]?.signature).toMatchObject({
      signerName: 'Juan S. Dela Cruz',
      recordedByName: 'Hazel S. Reyes',
    });
    // The signer can't withdraw a signature HR recorded for them.
    expect((await getAs(w, 'chief', applicationId)).can.withdraw).toBe(false);
    const named = { version: chiefSigned.version, decision: 'CERTIFIED', signerEmployeeId: w.ids.ao };
    expect(ok(await hr.post(appPath(applicationId, '/paper-signature'), named)).steps[1].state).toBe('DONE');
  });

  it("refuses HR's own application for recording, filing and Central Office", async () => {
    const own = await fileAs(w, 'hr');
    const hr = await w.api('hr');
    const v = own.version;
    const paper = await hr.post(appPath(own.applicationId, '/paper-signature'), {
      version: v,
      decision: 'CERTIFIED',
    });
    expect(err(paper).message).toBe('You cannot record signatures on your own application.');
    ok(await signAs(w, 'ao', own.applicationId, 'CERTIFIED'));
    ok(await signAs(w, 'rd', own.applicationId, 'APPROVED'));
    expect(err(await hr.post(appPath(own.applicationId, '/file'), {})).message).toBe(
      'Another HR staff member must file your own application.',
    );
    const owner = await w.api('owner');
    expect(ok(await owner.post(appPath(own.applicationId, '/file'), {})).status).toBe('APPROVED');
  });

  it('files only fully signed applications', async () => {
    const { applicationId } = await fileAs(w, 'staff');
    const hr = await w.api('hr');
    expect(err(await hr.post(appPath(applicationId, '/file'), {})).message).toBe(
      'Only fully signed applications can be filed.',
    );
  });
});
