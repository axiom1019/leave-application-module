/*
 * Shortcuts for the leave credit tests, named as in the GAS app's credits.test.ts: file() files any
 * leave type as someone (returning the raw response), approve() takes it through every signature and
 * HR filing, and creditsOf() / lineOf() read a person's credits table.
 */
import type { Prisma } from '@prisma/client';
import type { CreditLine, CreditsDto, LeaveForm } from '@leave/shared';
import { prisma } from '../lib/prisma';
import { ok, type Who, type World } from './dbFixtures';
import { key, signAs } from './leaveHelpers';

type Details = LeaveForm['details'];

function defaultDetails(leaveType: string, dates: string[]): Details {
  if (leaveType === 'WELLNESS') {
    return { purpose: 'Rest and recovery' };
  }
  if (leaveType === 'CTO') {
    return { hours: dates.length * 8 };
  }
  return {};
}

export async function file(w: World, who: Who, leaveType: string, dates: string[], details?: Details) {
  const api = await w.api(who);
  const form = {
    leaveType,
    details: details ?? defaultDetails(leaveType, dates),
    dates,
    commutation: 'NOT_REQUESTED',
  };
  return api.post('/api/applications', { idempotencyKey: key(), form });
}

/** Chief, Supervising AO and Regional Director sign; HR files it, so it is APPROVED. */
export async function approve(w: World, applicationId: string): Promise<void> {
  ok(await signAs(w, 'chief', applicationId, 'FOR_APPROVAL'));
  ok(await signAs(w, 'ao', applicationId, 'CERTIFIED'));
  ok(await signAs(w, 'rd', applicationId, 'APPROVED'));
  const hr = await w.api('hr');
  ok(await hr.post(`/api/applications/${applicationId}/file`, {}));
}

export async function creditsOf(w: World, who: Who): Promise<CreditsDto> {
  const api = await w.api(who);
  return ok<CreditsDto>(await api.get('/api/credits/me'));
}

export function lineOf(credits: CreditsDto, code: string): CreditLine {
  const line = credits.lines.find((entry) => entry.code === code);
  if (line === undefined) {
    throw new Error(`no ${code} line`);
  }
  return line;
}

/** Changes a person's record directly (solo parent, usual schedule); the employee API is tested elsewhere. */
export async function setPerson(w: World, who: Who, data: Prisma.EmployeeUpdateInput): Promise<void> {
  await prisma.employee.update({ where: { id: w.ids[who] }, data });
}

export async function saveCredits(w: World, who: Who, asOf: string, vlBalance: number, slBalance: number) {
  const hr = await w.api('hr');
  return ok<CreditsDto[]>(await hr.put(`/api/credits/${w.ids[who]}`, { asOf, vlBalance, slBalance }));
}
