/*
 * Builds "who am I" (the Me object in @leave/shared) for the signed-in person, the same way the GAS
 * app's buildMe did: their record, whether they are today's OIC, whether they sign anything, whether
 * they may file online, their schedule changes, and how many applications wait for their signature.
 */
import { fullName, manilaDate, type EmployeeDto, type Me, type Role } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { inboxCount } from '../applications/lists.service';
import type { EmployeeWithDivision } from './auth.types';

/** Roles that sign applications. */
const SIGNING_ROLES: Role[] = ['DIVISION_CHIEF', 'SUPERVISING_AO', 'CAO', 'REGIONAL_DIRECTOR'];

/** '2026-12-05' → the Date the database stores for that calendar day. */
function calendarDay(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

export function toEmployeeDto(employee: EmployeeWithDivision): EmployeeDto {
  return {
    employeeId: employee.id,
    email: employee.email,
    lastName: employee.lastName,
    firstName: employee.firstName,
    middleName: employee.middleName,
    fullName: fullName(employee),
    divisionId: employee.divisionId,
    divisionName: employee.division.name,
    divisionCode: employee.division.code,
    position: employee.position,
    salary: employee.salary,
    employmentType: employee.employmentType,
    soloParent: employee.soloParent,
    workSchedule: employee.workSchedule,
    roles: employee.roles,
    isActive: employee.isActive,
    removed: employee.removedAt !== null,
    hasSignature: employee.signatureFileId !== null,
    version: employee.version,
  };
}

async function isOicOn(employeeId: string, isoDate: string): Promise<boolean> {
  const day = calendarDay(isoDate);
  const count = await prisma.oicAssignment.count({
    where: { employeeId, deletedAt: null, startDate: { lte: day }, endDate: { gte: day } },
  });
  return count > 0;
}

/** Has a signing role, chairs a division, or has ever been named OIC (and it wasn't removed). */
async function isSignatory(employee: EmployeeWithDivision): Promise<boolean> {
  const hasSigningRole = employee.roles.some((role) => SIGNING_ROLES.includes(role));
  if (hasSigningRole) {
    return true;
  }
  const chairs = await prisma.division.count({ where: { chiefEmployeeId: employee.id } });
  if (chairs > 0) {
    return true;
  }
  const oicCount = await prisma.oicAssignment.count({ where: { employeeId: employee.id, deletedAt: null } });
  return oicCount > 0;
}

async function pilotDivisionIds(): Promise<string[]> {
  const row = await prisma.setting.findUnique({ where: { key: 'pilotDivisionIds' } });
  if (row === null || !Array.isArray(row.value)) {
    return [];
  }
  return row.value.filter((value): value is string => typeof value === 'string');
}

/** Why this person can't file online yet, or '' when they can. Same wording as the GAS app. */
async function filingBlock(employee: EmployeeWithDivision): Promise<string> {
  if (!employee.division.isActive) {
    return 'Your division is not set. Ask HR to update your record.';
  }
  const pilot = await pilotDivisionIds();
  if (pilot.length > 0 && !pilot.includes(employee.divisionId)) {
    return 'Online filing is open only to the pilot division for now. Please file on paper.';
  }
  return '';
}

export async function buildMe(employee: EmployeeWithDivision): Promise<Me> {
  const today = manilaDate(Date.now());
  const changes = await prisma.scheduleChange.findMany({
    where: { employeeId: employee.id, deletedAt: null },
    orderBy: { effectiveFrom: 'asc' },
  });
  const cannotFileReason = await filingBlock(employee);
  return {
    employee: toEmployeeDto(employee),
    isOicToday: await isOicOn(employee.id, today),
    scheduleChanges: changes.map((change) => ({
      from: change.effectiveFrom.toISOString().slice(0, 10),
      schedule: change.schedule,
    })),
    isSignatory: await isSignatory(employee),
    canFile: cannotFileReason === '',
    cannotFileReason,
    inboxCount: await inboxCount(employee.id),
  };
}
