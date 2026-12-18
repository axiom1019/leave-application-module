/*
 * Travel Orders and Locator Slips: staff type the number for days they are out of the office (no
 * approval in the app, Ace 2026-12-16). Staff add and remove their own; HR and the administrator can do
 * it for anyone. Removing keeps the row (deletedAt) so the audit log still makes sense.
 */
import { fullName, type SaveTravelMarkInput, type TravelMarkDto } from '@leave/shared';
import type { Employee, TravelMark } from '@prisma/client';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { isDtrOfficer } from '@leave/shared';
import { rolesOf } from '../../middleware/authorize';
import { audit } from '../audit/audit.service';

type Input = Omit<SaveTravelMarkInput, 'part'> & { part: NonNullable<SaveTravelMarkInput['part']> };

export function toMarkDto(mark: TravelMark & { createdBy: Employee }): TravelMarkDto {
  return {
    markId: mark.id,
    kind: mark.kind,
    number: mark.number,
    dateFrom: dateToDay(mark.dateFrom),
    dateTo: dateToDay(mark.dateTo),
    part: mark.part,
    purpose: mark.purpose,
    createdBy: fullName(mark.createdBy),
    createdAt: mark.createdAt.toISOString(),
  };
}

export async function addTravelMark(actor: Actor, employeeId: string, input: Input): Promise<TravelMarkDto> {
  const person = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  const mark = await prisma.$transaction(async (tx) => {
    // One at a time per person, so two quick clicks can't both pass the check below.
    await tx.$queryRaw`SELECT id FROM employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
    const twin = await tx.travelMark.findFirst({
      where: {
        employeeId,
        kind: input.kind,
        number: { equals: input.number.trim(), mode: 'insensitive' },
        dateFrom: dayToDate(input.dateFrom),
        dateTo: dayToDate(input.dateTo),
        part: input.part,
        deletedAt: null,
      },
    });
    if (twin !== null) {
      const label = input.kind === 'TRAVEL_ORDER' ? 'Travel Order' : 'Locator Slip';
      throw new AppError('CONFLICT', `${label} ${input.number} is already on these dates.`);
    }
    const created = await tx.travelMark.create({
      data: {
        employeeId,
        kind: input.kind,
        number: input.number,
        dateFrom: dayToDate(input.dateFrom),
        dateTo: dayToDate(input.dateTo),
        part: input.part,
        purpose: input.purpose ?? '',
        createdById: actor.employee.id,
      },
      include: { createdBy: true },
    });
    await audit(tx, actor, 'ADD_TRAVEL_MARK', created.id, {
      employeeId,
      kind: input.kind,
      number: input.number,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
      part: input.part,
    });
    return created;
  });
  return toMarkDto(mark);
}

/** The person's own mark, or anyone's for the DTR officer. */
export async function removeTravelMark(actor: Actor, markId: string): Promise<void> {
  const mark = await prisma.travelMark.findUnique({ where: { id: markId } });
  const allowed =
    mark !== null && (mark.employeeId === actor.employee.id || isDtrOfficer(rolesOf(actor.employee)));
  if (mark === null || mark.deletedAt !== null || !allowed) {
    throw new AppError('NOT_FOUND', 'That Travel Order or Locator Slip is not there.');
  }
  await prisma.$transaction(async (tx) => {
    await tx.travelMark.update({ where: { id: markId }, data: { deletedAt: new Date() } });
    await audit(tx, actor, 'REMOVE_TRAVEL_MARK', markId, {
      employeeId: mark.employeeId,
      number: mark.number,
    });
  });
}
