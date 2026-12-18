/*
 * Every role check lives in this file or in @leave/shared's access.ts, so who may do what is always easy
 * to find. authorize('ADMIN') guards a whole route by role (use it after requireAuth); allow(seesDtr)
 * guards it with one of the shared checks. rolesOf(person) is for rules inside a service that depend on
 * the record, e.g. "the applicant, or their leave officer, may cancel".
 *
 * The office jobs are split (Ace, 2026-12-18): a leave officer for regular staff and one for COS/JO
 * staff, a DTR officer, a schedule officer, a viewer who only looks, and People for the administrator.
 */
import type { RequestHandler } from 'express';
import { roleSet, type Role, type RoleSet } from '@leave/shared';
import { AppError } from '../lib/errors';

export function hasRole(person: { roles: readonly Role[] } | undefined, ...roles: Role[]): boolean {
  if (person === undefined) {
    return false;
  }
  return roles.some((role) => person.roles.includes(role));
}

export function rolesOf(person: { roles: readonly Role[] } | undefined): RoleSet {
  return roleSet(person?.roles ?? []);
}

export function authorize(...roles: Role[]): RequestHandler {
  return allow((r) => roles.some((role) => r.has(role)));
}

/** Guards a route with a check from @leave/shared (seesLeave, isDtrOfficer, …). */
export function allow(check: (roles: RoleSet) => boolean): RequestHandler {
  return (req, _res, next) => {
    if (!check(rolesOf(req.auth?.employee))) {
      throw new AppError('FORBIDDEN', 'You do not have access to this.');
    }
    next();
  };
}

export function requireAccess(ok: boolean): void {
  if (!ok) {
    throw new AppError('FORBIDDEN', 'You do not have access to this.');
  }
}
