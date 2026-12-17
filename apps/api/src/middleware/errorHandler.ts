/*
 * The one place that turns any error into a JSON response. Every error body has the same shape
 * (ApiErrorBody in @leave/shared): { error: { code, message, requestId, fields? } }.
 * Unexpected errors are logged in full but the browser only gets a short, safe message.
 */
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@leave/shared';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { requestIdOf } from '../lib/requestId';

/** Errors from Express itself (e.g. a body that isn't valid JSON) carry a 4xx status that is safe to pass on. */
function clientErrorStatus(err: unknown): number | null {
  if (typeof err !== 'object' || err === null || !('status' in err)) {
    return null;
  }
  const status = (err as { status: unknown }).status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return status;
  }
  return null;
}

/** Zod's built-in messages ("Too big: expected number to be <=400") in plain words. */
function plainMessage(issue: ZodError['issues'][number]): string {
  const limit =
    (issue as { maximum?: unknown; minimum?: unknown }).maximum ?? (issue as { minimum?: unknown }).minimum;
  const n = typeof limit === 'bigint' ? Number(limit) : (limit as number | undefined);
  const origin = (issue as { origin?: string }).origin;
  if (issue.code === 'too_big' && origin === 'number') {
    return `Must be ${n} or less.`;
  }
  if (issue.code === 'too_small' && origin === 'number') {
    return `Must be ${n} or more.`;
  }
  if (issue.code === 'too_big' && origin === 'string') {
    return `Too long: use at most ${n} characters.`;
  }
  if (issue.code === 'too_small' && origin === 'string') {
    return n === 1 ? 'This is required.' : `Too short: use at least ${n} characters.`;
  }
  if (issue.code === 'invalid_type') {
    return 'This is required or has the wrong kind of value.';
  }
  return issue.message;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = requestIdOf(req);

  // Input that failed a zod schema: list every field that is wrong.
  if (err instanceof ZodError) {
    const body: ApiErrorBody = {
      error: {
        code: 'VALIDATION',
        message: 'Some of the details are not valid.',
        requestId,
        fields: err.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: plainMessage(issue),
        })),
      },
    };
    res.status(400).json(body);
    return;
  }

  // An error we threw on purpose.
  if (err instanceof AppError) {
    const body: ApiErrorBody = { error: { code: err.code, message: err.message, requestId } };
    if (err.fields.length > 0) {
      body.error.fields = err.fields;
    }
    res.status(err.status).json(body);
    return;
  }

  const status = clientErrorStatus(err);
  if (status !== null) {
    const body: ApiErrorBody = {
      error: { code: 'VALIDATION', message: 'The request could not be read.', requestId },
    };
    res.status(status).json(body);
    return;
  }

  // Anything else is a bug: log the details, tell the browser almost nothing.
  logger.error({ err, requestId }, 'Unhandled error');
  const body: ApiErrorBody = {
    error: { code: 'INTERNAL', message: 'Something went wrong on the server.', requestId },
  };
  res.status(500).json(body);
};
