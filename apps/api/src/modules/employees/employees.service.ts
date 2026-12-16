/*
 * Staff records (ported from the GAS app's admin.ts). HR registers and edits people; only the system
 * administrator may give or remove the HR role, and nobody is made an administrator here (whoever has
 * it keeps it). An email is registered once. Staff may correct their own name, position and salary.
 */
import { Prisma } from '@prisma/client';
import {
  fullName,
  type EmployeeDto,
  type Role,
  type SaveEmployeeInput,
  type SaveMyProfileInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { hasRole } from '../../middleware/authorize';
import { audit } from '../audit/audit.service';
import { toEmployeeDto } from '../auth/me.service';
import { readSettings } from '../settings/settings.service';

const staleRecord = () =>
  new AppError('STALE_VERSION', 'Someone else changed this record. Reload and try again.');

export async function listEmployees(): Promise<EmployeeDto[]> {
  const people = await prisma.employee.findMany({
    include: { division: true },
    orderBy: { lastName: 'asc' },
  });
  return people.map(toEmployeeDto);
}

/** For the Regional Director's OIC picker: active people, without email or salary. */
export async function listEmployeesForRd(): Promise<EmployeeDto[]> {
  const people = await listEmployees();
  return people
    .filter((person) => person.isActive && !person.removed)
    .map((person) => ({ ...person, email: '', salary: '' }));
}

/** The roles to save: ADMIN is never given here, and anyone who has it keeps it. */
function rolesToSave(asked: readonly Role[], before: Role[] | undefined): Role[] {
  const roles: Role[] = [...new Set(asked.filter((role) => role !== 'ADMIN'))];
  if (before?.includes('ADMIN')) {
    roles.push('ADMIN');
  }
  return roles;
}

/** Registers someone (no id) or changes their record. */
export async function saveEmployee(
  actor: Actor,
  employeeId: string | undefined,
  input: SaveEmployeeInput,
): Promise<EmployeeDto> {
  const division = await prisma.division.findUnique({ where: { id: input.divisionId } });
  if (division === null) {
    throw new AppError('VALIDATION', 'Choose a division.', [
      { path: 'divisionId', message: 'Choose a division' },
    ]);
  }
  const email = input.email.toLowerCase();

  const savedId = await prisma.$transaction(async (tx) => {
    const sameEmail = await tx.employee.findUnique({ where: { email } });
    if (sameEmail !== null && sameEmail.id !== employeeId) {
      const where =
        sameEmail.removedAt === null
          ? ''
          : ' (a removed account: tick "Show removed" on People and restore it)';
      throw new AppError('CONFLICT', `${email} is already registered to ${fullName(sameEmail)}${where}.`, [
        { path: 'email', message: 'Already registered' },
      ]);
    }
    const before =
      employeeId === undefined ? null : await tx.employee.findUnique({ where: { id: employeeId } });
    if (employeeId !== undefined && before === null) {
      throw new AppError('NOT_FOUND', 'Employee not found.');
    }
    if (before !== null && input.version !== undefined && before.version !== input.version) {
      throw staleRecord();
    }

    const roles = rolesToSave(input.roles, before?.roles);
    const hrChanges = roles.includes('HR') !== Boolean(before?.roles.includes('HR'));
    if (hrChanges && !hasRole(actor.employee, 'ADMIN')) {
      throw new AppError('FORBIDDEN', 'Only the system administrator can give or remove the HR role.');
    }

    const data = {
      email,
      lastName: input.lastName,
      firstName: input.firstName,
      middleName: input.middleName ?? '',
      divisionId: input.divisionId,
      position: input.position,
      salary: input.salary ?? '',
      employmentType: input.employmentType,
      soloParent: input.employmentType === 'COS' ? false : Boolean(input.soloParent),
      workSchedule: input.workSchedule ?? before?.workSchedule ?? 'STANDARD',
      roles,
      // A removed account stays off until it is restored.
      isActive: before?.removedAt ? false : input.isActive,
    };
    const summary = (person: typeof data | null) =>
      person === null
        ? null
        : {
            email: person.email,
            roles: person.roles,
            isActive: person.isActive,
            soloParent: person.soloParent,
          };

    if (before === null) {
      const created = await tx.employee.create({ data });
      await audit(tx, actor, 'REGISTER_EMPLOYEE', created.id, { ...summary(data), before: null });
      return created.id;
    }
    await tx.employee.update({ where: { id: before.id }, data: { ...data, version: { increment: 1 } } });
    await audit(tx, actor, 'UPDATE_EMPLOYEE', before.id, { ...summary(data), before: summary(before) });
    return before.id;
  });

  const saved = await prisma.employee.findUniqueOrThrow({
    where: { id: savedId },
    include: { division: true },
  });
  return toEmployeeDto(saved);
}

/**
 * Remove an account (soft delete), or bring a removed one back (restore). Nothing is deleted: the
 * person's applications, credits, DTR and the audit trail keep their name. A removed account is
 * switched off, so it can't sign in, and its open sessions are revoked.
 */
export async function removeEmployee(
  actor: Actor,
  employeeId: string,
  restore: boolean,
): Promise<EmployeeDto> {
  await prisma.$transaction(async (tx) => {
    const before = await tx.employee.findUnique({ where: { id: employeeId }, include: { chiefOf: true } });
    if (before === null) {
      throw new AppError('NOT_FOUND', 'Employee not found.');
    }
    if (restore === (before.removedAt === null)) {
      return; // already removed / already back
    }
    if (!restore) {
      if (before.id === actor.employee.id) {
        throw new AppError('VALIDATION', 'You cannot remove your own account.');
      }
      if (before.roles.includes('ADMIN')) {
        throw new AppError('VALIDATION', 'The system administrator account cannot be removed.');
      }
      const chiefOf = before.chiefOf.find((division) => division.isActive);
      if (chiefOf !== undefined) {
        throw new AppError(
          'VALIDATION',
          `${fullName(before)} is the chief of ${chiefOf.name}. Choose another chief under Setup first.`,
        );
      }
    }
    await tx.employee.update({
      where: { id: before.id },
      data: {
        isActive: restore,
        removedAt: restore ? null : new Date(),
        removedById: restore ? null : actor.employee.id,
        version: { increment: 1 },
      },
    });
    if (!restore) {
      await tx.session.updateMany({
        where: { employeeId: before.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await audit(tx, actor, restore ? 'RESTORE_EMPLOYEE' : 'REMOVE_EMPLOYEE', before.id, {
      email: before.email,
      name: fullName(before),
    });
  });
  const saved = await prisma.employee.findUniqueOrThrow({
    where: { id: employeeId },
    include: { division: true },
  });
  return toEmployeeDto(saved);
}

/** "My profile": staff correct their own name, position and salary, when Settings allow it. */
export async function saveMyProfile(actor: Actor, input: SaveMyProfileInput): Promise<EmployeeDto> {
  const settings = await readSettings();
  if (!settings.profileSelfEdit) {
    throw new AppError(
      'FORBIDDEN',
      'Editing your own profile is switched off. Ask HR to correct your record.',
    );
  }
  await prisma.$transaction(async (tx) => {
    const before = await tx.employee.findUniqueOrThrow({ where: { id: actor.employee.id } });
    const after = {
      lastName: input.lastName,
      firstName: input.firstName,
      middleName: input.middleName ?? '',
      position: input.position,
      salary: input.salary ?? '',
    };
    // Only save if nobody changed the record since the person opened it.
    const result = await tx.employee.updateMany({
      where: { id: before.id, version: input.version },
      data: { ...after, version: { increment: 1 } },
    });
    if (result.count === 0) {
      throw new AppError('STALE_VERSION', 'Your record was changed in the meantime. Reload and try again.');
    }
    const pick = (person: typeof after) => ({
      lastName: person.lastName,
      firstName: person.firstName,
      middleName: person.middleName,
      position: person.position,
      salary: person.salary,
    });
    await audit(tx, actor, 'UPDATE_OWN_PROFILE', before.id, {
      before: pick(before),
      after: pick(after),
    } as Prisma.JsonObject);
  });
  const saved = await prisma.employee.findUniqueOrThrow({
    where: { id: actor.employee.id },
    include: { division: true },
  });
  return toEmployeeDto(saved);
}
