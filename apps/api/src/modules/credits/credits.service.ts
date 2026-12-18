/*
 * Leave balances: each person sees their own; HR, the administrator and the Supervising AO see
 * everyone's (the AO needs them for 7.A); only HR and the administrator change the leave card balance.
 * The routes check the roles (credits.routes.ts).
 */
import {
  asOfProblem,
  manilaDate,
  type CreditHistoryDto,
  type CreditsDto,
  type SaveCreditsInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';
import { creditsFor, loadCreditInputs, lockPerson, personOf } from './credits.data';
import { buildHistory } from './credits.history';
import { buildCredits, type CreditInputs } from './credits.rules';

export async function myCredits(actor: Actor): Promise<CreditsDto> {
  return creditsFor(prisma, await personOf(prisma, actor.employee.id));
}

/** Transaction details (earned and deducted, with the balance after each) for one person's credits. */
export async function creditHistory(employeeId: string): Promise<CreditHistoryDto[]> {
  const person = await personOf(prisma, employeeId);
  const inputs = (await loadCreditInputs(prisma, [person])).get(person.id) as CreditInputs;
  return buildHistory(inputs, manilaDate(Date.now()));
}

export async function listCredits(): Promise<CreditsDto[]> {
  const people = await prisma.employee.findMany({ where: { isActive: true } });
  const inputs = await loadCreditInputs(prisma, people);
  const today = manilaDate(Date.now());
  const list = people.map((person) => buildCredits(inputs.get(person.id) as CreditInputs, today));
  return list.sort(
    (a, b) => a.divisionName.localeCompare(b.divisionName) || a.employeeName.localeCompare(b.employeeName),
  );
}

/** HR copies the VL and SL balance from the leave card, as of a date. */
export async function saveCredits(
  actor: Actor,
  employeeId: string,
  input: SaveCreditsInput,
): Promise<CreditsDto[]> {
  await prisma.$transaction(async (tx) => {
    await lockPerson(tx, employeeId);
    const badAsOf = asOfProblem(input.asOf, manilaDate(Date.now()));
    if (badAsOf !== null) {
      throw new AppError('VALIDATION', badAsOf, [{ path: 'asOf', message: badAsOf }]);
    }
    const data = {
      asOf: dayToDate(input.asOf),
      vlBalance: input.vlBalance,
      slBalance: input.slBalance,
      splLeft: input.splLeft ?? null,
      flLeft: input.flLeft ?? null,
      wellnessLeft: input.wellnessLeft ?? null,
      updatedById: actor.employee.id,
    };
    await tx.leaveCredit.upsert({ where: { employeeId }, create: { employeeId, ...data }, update: data });
    await audit(tx, actor, 'SAVE_CREDITS', employeeId, { ...input });
  });
  return listCredits();
}
