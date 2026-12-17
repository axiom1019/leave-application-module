/*
 * Employees (staff records HR keeps): the add/edit form HR uses, the "My profile" form staff use,
 * and the employee shape the API sends back.
 */
import { z } from 'zod';
import {
  EMPLOYMENT_TYPES,
  ROLES,
  WORK_SCHEDULES,
  type EmploymentType,
  type Role,
  type PersonSchedule,
} from './constants';
import { email, id, text, version } from './schemaParts';

export const saveEmployeeInput = z.object({
  /** Missing when HR adds a new employee. */
  version: version.optional(),
  email,
  lastName: text(80).min(1, 'Required'),
  firstName: text(80).min(1, 'Required'),
  middleName: text(80).optional(),
  divisionId: id,
  /** May be blank: staff fill it in under My profile. */
  position: text(120),
  salary: text(30).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  soloParent: z.boolean().optional(),
  workSchedule: z.enum(WORK_SCHEDULES).optional(),
  roles: z.array(z.enum(ROLES)).max(ROLES.length),
  isActive: z.boolean(),
});
export type SaveEmployeeInput = z.infer<typeof saveEmployeeInput>;

/** What staff may change on their own record. Email, division, employment type and roles stay with HR. */
export const saveMyProfileInput = z.object({
  version,
  lastName: text(80).min(1, 'Required'),
  firstName: text(80).min(1, 'Required'),
  middleName: text(80).optional(),
  position: text(120).min(1, 'Required'),
  salary: text(30).optional(),
});
export type SaveMyProfileInput = z.infer<typeof saveMyProfileInput>;

export interface EmployeeDto {
  employeeId: string;
  email: string;
  lastName: string;
  firstName: string;
  middleName: string;
  fullName: string;
  divisionId: string;
  divisionName: string;
  /** Short name (e.g. AFD), for tables on small screens. */
  divisionCode: string;
  position: string;
  salary: string;
  employmentType: EmploymentType;
  soloParent: boolean;
  workSchedule: PersonSchedule;
  roles: Role[];
  isActive: boolean;
  /** HR removed the account (soft delete): hidden on People unless "Show removed" is ticked. */
  removed: boolean;
  hasSignature: boolean;
  version: number;
}

/** "Juan D. Dela Cruz": first name, middle initial, last name (same as the GAS app). */
export function fullName(person: { firstName: string; middleName: string; lastName: string }): string {
  const parts = [person.firstName];
  if (person.middleName !== '') {
    parts.push(`${person.middleName.charAt(0)}.`);
  }
  parts.push(person.lastName);
  return parts.filter((part) => part !== '').join(' ');
}
