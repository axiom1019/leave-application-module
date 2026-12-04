/*
 * Builds the Express app: security headers, request ids and logging, JSON bodies, rate limits, the
 * feature routes, then the 404 and error handlers. server.ts starts it; tests call createApp()
 * directly so they don't need a running server.
 */
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { healthRouter } from './modules/health/health.routes';

/** Reuses the caller's X-Request-Id if it looks sane, otherwise makes a new one. */
function pickRequestId(incoming: string | string[] | undefined): string {
  if (typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return randomUUID();
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  // Every request gets an id, which is logged and sent back in the X-Request-Id header.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const requestId = pickRequestId(req.headers['x-request-id']);
        res.setHeader('X-Request-Id', requestId);
        return requestId;
      },
    }),
  );

  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // A general limit for everything; sign-in routes get a stricter one in Phase 3.
  app.use(
    '/api',
    rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }),
  );

  // Feature routes. Each feature adds one line here.
  app.use('/api/health', healthRouter);

  // These two must stay last: anything not matched above is a 404, and errors end up here.
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
