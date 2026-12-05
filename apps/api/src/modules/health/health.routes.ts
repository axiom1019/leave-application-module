/*
 * GET /api/health → { status, database, ... }. Used by you (is the API up? can it reach the database?),
 * by the web app's start page, and later by Docker to restart the API if it stops answering.
 * Anyone may call it. It answers 503 when the database can't be reached.
 */
import { Router } from 'express';
import { APP_NAME, manilaDateTime, type HealthDto } from '@leave/shared';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';

export const healthRouter = Router();

async function databaseIsReachable(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

healthRouter.get('/', async (_req, res) => {
  const databaseOk = await databaseIsReachable();
  const health: HealthDto = {
    status: databaseOk ? 'ok' : 'degraded',
    database: databaseOk ? 'ok' : 'unavailable',
    app: APP_NAME,
    environment: env.NODE_ENV,
    time: manilaDateTime(Date.now()),
  };
  res.status(databaseOk ? 200 : 503).json(health);
});
