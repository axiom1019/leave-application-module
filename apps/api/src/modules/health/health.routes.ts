/*
 * GET /api/health → { status: 'ok', ... }. Used by you (is the API up?), by the web app's start
 * page, and later by Docker to restart the API if it stops answering. Anyone may call it.
 */
import { Router } from 'express';
import { APP_NAME, manilaDateTime, type HealthDto } from '@leave/shared';
import { env } from '../../config/env';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const health: HealthDto = {
    status: 'ok',
    app: APP_NAME,
    environment: env.NODE_ENV,
    time: manilaDateTime(Date.now()),
  };
  res.json(health);
});
