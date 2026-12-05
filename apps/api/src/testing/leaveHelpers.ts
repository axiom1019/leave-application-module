/*
 * Shortcuts for the leave tests, named as in the GAS app's workflow.test.ts: vacation() builds a
 * vacation leave form, fileAs() files it as someone, signAs() signs the current step as someone.
 */
import { randomUUID } from 'node:crypto';
import type { ApplicationDetail, LeaveForm } from '@leave/shared';
import { ok, type Who, type World } from './dbFixtures';

export const vacation = (dates: string[]): LeaveForm => ({
  leaveType: 'VL',
  details: { location: 'PH', locationText: 'Bukidnon' },
  dates,
  commutation: 'NOT_REQUESTED',
});

export const key = (): string => randomUUID();

export async function fileAs(
  w: World,
  who: Who,
  form: LeaveForm = vacation(['2026-12-07', '2026-12-08', '2026-12-09']),
): Promise<ApplicationDetail> {
  const api = await w.api(who);
  return ok<ApplicationDetail>(await api.post('/api/applications', { idempotencyKey: key(), form }));
}

export async function getAs(w: World, who: Who, applicationId: string): Promise<ApplicationDetail> {
  const api = await w.api(who);
  return ok<ApplicationDetail>(await api.get(`/api/applications/${applicationId}`));
}

/** Signs on paper with the version the signer just opened. Returns the raw response. */
export async function signAs(
  w: World,
  who: Who,
  applicationId: string,
  decision: string,
  extra: Record<string, unknown> = {},
) {
  const app = await getAs(w, who, applicationId);
  const api = await w.api(who);
  return api.post(`/api/applications/${applicationId}/sign`, {
    version: app.version,
    method: 'PAPER',
    decision,
    ...extra,
  });
}

/** Admin: change one setting. */
export async function setSetting(w: World, change: Record<string, unknown>) {
  const api = await w.api('owner');
  const settings = ok(await api.get('/api/settings'));
  return api.put('/api/settings', { ...settings, ...change });
}

/** The printable form (HTML and file name) as someone sees it. */
export async function formAs(w: World, who: Who, applicationId: string) {
  const api = await w.api(who);
  return ok<{ html: string; fileName: string }>(await api.get(`/api/applications/${applicationId}/form`));
}
