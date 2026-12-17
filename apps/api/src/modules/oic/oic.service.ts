/*
 * OIC Regional Director assignments: who signs for the RD, from which date to which date. The RD (or
 * the system administrator) names them; HR can see them. Two assignments may not overlap. Removing
 * one keeps the row with deletedAt set, so the history stays.
 */
import { fullName, type OicDto, type SaveOicInput } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';
import { loadCtx, toApp } from '../applications/applications.model';
import { eligibleSigners } from '../applications/signers';
import { notifySigners, Outbox } from '../notify/notify.service';

export async function listOic(): Promise<OicDto[]> {
  const rows = await prisma.oicAssignment.findMany({
    where: { deletedAt: null },
    include: { employee: true },
    orderBy: { startDate: 'desc' },
  });
  const creatorIds = [...new Set(rows.map((row) => row.createdById))];
  const creators = await prisma.employee.findMany({ where: { id: { in: creatorIds } } });
  const creatorName = new Map(creators.map((person) => [person.id, fullName(person)]));
  return rows.map((row) => ({
    assignmentId: row.id,
    employeeId: row.employeeId,
    employeeName: fullName(row.employee),
    startDate: dateToDay(row.startDate),
    endDate: dateToDay(row.endDate),
    remarks: row.remarks,
    createdBy: creatorName.get(row.createdById) ?? '',
  }));
}

export async function saveOic(actor: Actor, input: SaveOicInput): Promise<OicDto[]> {
  const person = await prisma.employee.findUnique({ where: { id: input.employeeId } });
  if (person === null || !person.isActive) {
    throw new AppError('VALIDATION', 'Choose an active employee.', [
      { path: 'employeeId', message: 'Choose an active employee' },
    ]);
  }
  // The OIC Regional Director rotates among the Division Chiefs: the Division Chief role, or named as a
  // division's chief (Ace's rule; GAS allowed anyone).
  const heads = await prisma.division.count({ where: { chiefEmployeeId: person.id, isActive: true } });
  if (!person.roles.includes('DIVISION_CHIEF') && heads === 0) {
    throw new AppError('VALIDATION', 'The OIC Regional Director must be one of the Division Chiefs.', [
      { path: 'employeeId', message: 'Choose a Division Chief' },
    ]);
  }
  await prisma.$transaction(async (tx) => {
    // Lock the table's rows for this check, so two people naming an OIC at once can't both get in.
    await tx.$executeRaw`LOCK TABLE oic_assignments IN SHARE ROW EXCLUSIVE MODE`;
    const overlap = await tx.oicAssignment.findFirst({
      where: {
        deletedAt: null,
        startDate: { lte: dayToDate(input.endDate) },
        endDate: { gte: dayToDate(input.startDate) },
      },
    });
    if (overlap !== null) {
      throw new AppError(
        'CONFLICT',
        `Another OIC is already assigned from ${dateToDay(overlap.startDate)} to ${dateToDay(overlap.endDate)}.`,
      );
    }
    const created = await tx.oicAssignment.create({
      data: {
        employeeId: input.employeeId,
        startDate: dayToDate(input.startDate),
        endDate: dayToDate(input.endDate),
        remarks: input.remarks ?? '',
        createdById: actor.employee.id,
      },
    });
    await audit(tx, actor, 'ASSIGN_OIC', created.id, { ...input });
  });
  await notifyOicOfWaiting(input.employeeId);
  return listOic();
}

/**
 * Applications already waiting at the Regional Director's step that now go to the new OIC (filed in their
 * term, or waiting during it): email the OIC once about each one.
 */
async function notifyOicOfWaiting(oicEmployeeId: string): Promise<void> {
  const ctx = await loadCtx(prisma);
  const rows = await prisma.application.findMany({ where: { status: 'PENDING' }, include: { steps: true } });
  const outbox = new Outbox();
  for (const app of rows.map(toApp)) {
    const step = app.flow[app.currentStep];
    if (step?.signatory !== 'REGIONAL_DIRECTOR') {
      continue;
    }
    const oic = eligibleSigners(ctx, app, step).filter(
      (entry) => entry.oic && entry.employee.id === oicEmployeeId,
    );
    notifySigners(
      outbox,
      app,
      oic.map((entry) => entry.employee),
      fullName(app),
    );
  }
  await outbox.send();
}

export async function deleteOic(actor: Actor, assignmentId: string): Promise<OicDto[]> {
  await prisma.$transaction(async (tx) => {
    const row = await tx.oicAssignment.findUnique({ where: { id: assignmentId } });
    if (row === null || row.deletedAt !== null) {
      throw new AppError('NOT_FOUND', 'Assignment not found.');
    }
    await tx.oicAssignment.update({ where: { id: assignmentId }, data: { deletedAt: new Date() } });
    await audit(tx, actor, 'REMOVE_OIC', assignmentId);
  });
  return listOic();
}
