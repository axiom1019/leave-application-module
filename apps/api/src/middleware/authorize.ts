/*
 * Every role check lives in this file, so who may do what is always easy to find.
 * authorize('HR', 'ADMIN') guards a whole route (use it after requireAuth).
 * hasRole(employee, 'HR', 'ADMIN') is for rules inside a service that depend on the record, e.g.
 * "the applicant, or HR, may cancel".
 */
import type { RequestHandler } from 'express';
import type { Role } from '@leave/shared';
import { AppError } from '../lib/errors';

export function hasRole(person: { roles: readonly Role[] } | undefined, ...roles: Role[]): boolean {
  if (person === undefined) {
    return false;
  }
  return roles.some((role) => person.roles.includes(role));
}

/** HR staff and the system administrator handle records for everyone. */
export function isHr(person: { roles: readonly Role[] }): boolean {
  return hasRole(person, 'HR', 'ADMIN');
}

export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!hasRole(req.auth?.employee, ...roles)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this.');
    }
    next();
  };
}
