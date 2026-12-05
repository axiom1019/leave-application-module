/*
 * authorize('HR', 'ADMIN') lets a request through only when the signed-in person has at least one of
 * those roles. Use it after requireAuth. This is the ONLY place role checks happen, so who may do what
 * is always visible in the routes file:  router.get('/', requireAuth, authorize('HR'), handler)
 */
import type { RequestHandler } from 'express';
import type { Role } from '@leave/shared';
import { AppError } from '../lib/errors';

export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    const myRoles = req.auth?.employee.roles ?? [];
    const allowed = roles.some((role) => myRoles.includes(role));
    if (!allowed) {
      throw new AppError('FORBIDDEN', 'You do not have access to this.');
    }
    next();
  };
}
