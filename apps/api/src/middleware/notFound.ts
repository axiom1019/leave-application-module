/*
 * Answers any /api address that no route matched with a 404 in the usual error shape.
 */
import type { RequestHandler } from 'express';
import type { ApiErrorBody } from '@leave/shared';
import { requestIdOf } from '../lib/requestId';

export const notFound: RequestHandler = (req, res) => {
  const body: ApiErrorBody = {
    error: {
      code: 'NOT_FOUND',
      message: 'There is no such address in the API.',
      requestId: requestIdOf(req),
    },
  };
  res.status(404).json(body);
};
