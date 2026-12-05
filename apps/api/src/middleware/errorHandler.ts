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
          message: issue.message,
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
