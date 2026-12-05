/*
 * Put requireAuth in front of every route that needs a signed-in person. It loads the session from the
 * cookie (see modules/auth/session.ts) and answers 401 "Please sign in again." when there is none.
 * After it, req.auth holds the session and the employee.
 */
import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { loadSession } from '../modules/auth/session';

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const auth = await loadSession(req);
  if (auth === null) {
    throw new AppError('UNAUTHENTICATED', 'Please sign in again.');
  }
  req.auth = auth;
  next();
};
