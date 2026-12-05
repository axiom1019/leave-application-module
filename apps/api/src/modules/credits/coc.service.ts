/*
 * Compensatory overtime credits (COC), which CTO is taken from. HR records COC earned from overtime,
 * or deducts CTO hours taken outside the app (stored as negative hours), and can delete either to undo
 * it. A deduction never takes more than is left. A COC lapses after December 31 of the year after it is earned.
 */
import {
  cocExpiresOn,
  cocLapsedOn,
  CREDIT_RULES,
  manilaDate,
  type CocDto,
  type SaveCocInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';
import { creditsFor, loadCreditInputs, lockPerson, personOf } from './credits.data';
import { cocRemaining, round3, type CreditInputs } from './credits.rules';

/** A person's COC entries, newest first, with what is left of each. */
export async function listCoc(employeeId: string, db: Db = prisma): Promise<CocDto[]> {
  const person = await personOf(db, employeeId);
  const inputs = (await loadCreditInputs(db, [person])).get(person.id) as CreditInputs;
  const approvedCto = inputs.apps.filter((app) => app.leaveType === 'CTO' && app.status === 'APPROVED');
  const left = cocRemaining(inputs.coc, approvedCto);
  const today = manilaDate(Date.now());
  const entries = [...inputs.coc].sort(
    (a, b) => a.earnedOn.localeCompare(b.earnedOn) || a.entryId.localeCompare(b.entryId),
  );
  return entries.reverse().map((entry): CocDto => {
    const base = { entryId: entry.entryId, employeeId, earnedOn: entry.earnedOn, reference: entry.reference };
    if (entry.hours < 0) {
      return { ...base, kind: 'DEDUCTED', hours: -entry.hours, expiresOn: '', remainingHours: 0 };
    }
    const expiresOn = cocExpiresOn(entry.earnedOn);
    let remainingHours = 0;
    if (!cocLapsedOn(entry.earnedOn, today)) {
      remainingHours = round3(left.get(entry.entryId) ?? 0);
    }
    return { ...base, kind: 'EARNED', hours: entry.hours, expiresOn, remainingHours };
  });
}

export async function saveCoc(actor: Actor, employeeId: string, input: SaveCocInput): Promise<CocDto[]> {
  const deduct = input.kind === 'DEDUCTED';
  await prisma.$transaction(async (tx) => {
    const person = await lockPerson(tx, employeeId);
    if (input.earnedOn > manilaDate(Date.now())) {
      const message = deduct ? 'Use the date the CTO was taken' : 'Use the date the overtime was rendered';
      throw new AppError(
        'VALIDATION',
        deduct ? 'The date is in the future.' : 'The COC date is in the future.',
        [{ path: 'earnedOn', message }],
      );
    }
    if (deduct) {
      const cto = (await creditsFor(tx, person)).lines.find((entry) => entry.code === 'CTO');
      const leftHours = round3(Math.max(0, cto?.available ?? 0) * CREDIT_RULES.hoursPerDay);
      if (input.hours > leftHours + 1e-9) {
        const message = `Only ${leftHours} hours of CTO are left to deduct.`;
        throw new AppError('VALIDATION', message, [{ path: 'hours', message }]);
      }
    }
    const entry = await tx.cocEntry.create({
      data: {
        employeeId,
        earnedOn: dayToDate(input.earnedOn),
        hours: deduct ? -input.hours : input.hours,
        reference: input.reference,
        createdById: actor.employee.id,
      },
    });
    await audit(tx, actor, deduct ? 'DEDUCT_CTO' : 'ADD_COC', employeeId, { entryId: entry.id, ...input });
  });
  return listCoc(employeeId);
}

/** Soft delete, so the audit log and the old figures can still be traced. */
export async function deleteCoc(actor: Actor, entryId: string): Promise<CocDto[]> {
  const employeeId = await prisma.$transaction(async (tx) => {
    const entry = await tx.cocEntry.findUnique({ where: { id: entryId } });
    if (entry === null || entry.deletedAt !== null) {
      throw new AppError('NOT_FOUND', 'COC entry not found.');
    }
    await lockPerson(tx, entry.employeeId);
    const updated = await tx.cocEntry.updateMany({
      where: { id: entryId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new AppError('NOT_FOUND', 'COC entry not found.');
    }
    await audit(tx, actor, 'DELETE_COC', entry.employeeId, {
      entryId,
      earnedOn: entry.earnedOn.toISOString().slice(0, 10),
      hours: Number(entry.hours),
      reference: entry.reference,
    });
    return entry.employeeId;
  });
  return listCoc(employeeId);
}
