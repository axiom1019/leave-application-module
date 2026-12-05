/*
 * Divisions of the regional office and who chairs each one. The chief signs as Division Chief for
 * the division's staff. A division marked "no chief" (Legal, the Office of the RD) skips that step.
 */
import type { Division, Employee } from '@prisma/client';
import type { DivisionDto, SaveDivisionInput } from '@leave/shared';
import { fullName } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';

type DivisionWithChief = Division & { chief: Employee | null };

function toDto(division: DivisionWithChief): DivisionDto {
  return {
    divisionId: division.id,
    code: division.code,
    name: division.name,
    chiefEmployeeId: division.chiefEmployeeId ?? '',
    chiefName: division.chief ? fullName(division.chief) : '',
    noChief: division.noChief,
    isActive: division.isActive,
  };
}

export async function listDivisions(): Promise<DivisionDto[]> {
  const divisions = await prisma.division.findMany({ include: { chief: true }, orderBy: { name: 'asc' } });
  return divisions.map(toDto);
}

/** Adds a division (no id) or changes one. */
export async function saveDivision(
  actor: Actor,
  divisionId: string | undefined,
  input: SaveDivisionInput,
): Promise<DivisionDto> {
  const chiefId = input.noChief ? null : input.chiefEmployeeId || null;
  if (chiefId !== null) {
    const chief = await prisma.employee.findUnique({ where: { id: chiefId } });
    if (chief === null || !chief.isActive) {
      throw new AppError('VALIDATION', 'Choose an active employee as chief.', [
        { path: 'chiefEmployeeId', message: 'Choose an active employee' },
      ]);
    }
  }
  const code = input.code.toUpperCase();
  const clash = await prisma.division.findUnique({ where: { code } });
  if (clash !== null && clash.id !== divisionId) {
    throw new AppError('CONFLICT', `The code ${code} is already used by ${clash.name}.`, [
      { path: 'code', message: 'Already used' },
    ]);
  }

  const data = {
    code,
    name: input.name,
    chiefEmployeeId: chiefId,
    noChief: Boolean(input.noChief),
    isActive: input.isActive,
  };
  const savedId = await prisma.$transaction(async (tx) => {
    if (divisionId === undefined) {
      const created = await tx.division.create({ data });
      await audit(tx, actor, 'CREATE_DIVISION', created.id, data);
      return created.id;
    }
    const before = await tx.division.findUnique({ where: { id: divisionId } });
    if (before === null) {
      throw new AppError('NOT_FOUND', 'Division not found.');
    }
    await tx.division.update({ where: { id: divisionId }, data });
    await audit(tx, actor, 'UPDATE_DIVISION', divisionId, { ...data, before });
    return divisionId;
  });
  const saved = await prisma.division.findUniqueOrThrow({ where: { id: savedId }, include: { chief: true } });
  return toDto(saved);
}
