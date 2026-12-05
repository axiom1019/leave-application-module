/*
 * The Actor is "who is doing this": the signed-in employee plus the request id for the audit log.
 * Routes build it from the request (actorOf) and pass it to services, so services never need the
 * Express request and tests can call them directly.
 */
import type { Request } from 'express';
import type { EmployeeWithDivision } from '../modules/auth/auth.types';
import { AppError } from './errors';
import { requestIdOf } from './requestId';

export interface Actor {
  employee: EmployeeWithDivision;
  requestId: string;
}

/** Use after requireAuth. */
export function actorOf(req: Request): Actor {
  if (req.auth === undefined) {
    throw new AppError('UNAUTHENTICATED', 'Please sign in again.');
  }
  return { employee: req.auth.employee, requestId: requestIdOf(req) };
}
