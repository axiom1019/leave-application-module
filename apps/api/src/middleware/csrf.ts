/*
 * Stops other websites from making a signed-in browser do things here (CSRF). Two checks:
 * requireSameOrigin (on every /api write): a browser always says which site sent a write; refuse any other site.
 * requireCsrf (after requireAuth): the write must carry the X-CSRF-Token that only our own page got from /api/auth/me.
 */
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { safeEqual } from '../lib/crypto';
import { AppError } from '../lib/errors';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const securityCheckFailed = () =>
  new AppError('FORBIDDEN', 'Security check failed. Refresh the page and try again.');

export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  if (!WRITE_METHODS.has(req.method)) {
    next();
    return;
  }
  const origin = req.get('origin');
  if (origin !== undefined && !env.FRONTEND_URL.includes(origin)) {
    throw securityCheckFailed();
  }
  next();
};

export const requireCsrf: RequestHandler = (req, _res, next) => {
  if (!WRITE_METHODS.has(req.method)) {
    next();
    return;
  }
  const sent = req.get('x-csrf-token');
  if (req.auth === undefined || typeof sent !== 'string') {
    throw securityCheckFailed();
  }
  if (!safeEqual(sent, req.auth.csrfToken)) {
    throw securityCheckFailed();
  }
  next();
};
