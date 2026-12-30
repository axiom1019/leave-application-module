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
import { requireSameOrigin } from './middleware/csrf';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { refuseNullCharacters } from './middleware/nullCharacters';
import { authRouter } from './modules/auth/auth.routes';
import { devSignInRouter } from './modules/auth/devSignIn.routes';
import { applicationsRouter } from './modules/applications/applications.routes';
import { creditsRouter, schedulesRouter } from './modules/credits/credits.routes';
import { signaturesRouter } from './modules/signatures/signatures.routes';
import { calendarRouter } from './modules/calendar/calendar.routes';
import { importRouter } from './modules/import/import.routes';
import { ATTENDANCE_UPLOAD_PATH, attendanceRouter } from './modules/attendance/attendance.routes';
import { DOCUMENT_UPLOAD_PATH, recordsRouter } from './modules/records/records.routes';
import { dtrRouter } from './modules/attendance/dtr.routes';
import { GAS_IMPORT_PATH, gasImportRouter } from './modules/gasImport/gasImport.routes';
import { divisionsRouter } from './modules/divisions/divisions.routes';
import { employeesRouter, profileRouter } from './modules/employees/employees.routes';
import { auditRouter } from './modules/audit/audit.routes';
import { healthRouter } from './modules/health/health.routes';
import { holidaysRouter } from './modules/holidays/holidays.routes';
import { oicRouter } from './modules/oic/oic.routes';
import { bootstrapRouter, settingsRouter } from './modules/settings/settings.routes';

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
  // 1 MB for every request, except the administrator's GAS import file (up to 50 MB) and a month of
  // biometric rows (up to 5 MB).
  const smallJson = express.json({ limit: '1mb' });
  const mediumJson = express.json({ limit: '5mb' });
  const largeJson = express.json({ limit: '50mb' });
  app.use((req, res, next) => {
    // 201 file scans are read by their own route, after it has checked who is sending them.
    if (DOCUMENT_UPLOAD_PATH.test(req.path)) {
      next();
      return;
    }
    (req.path === GAS_IMPORT_PATH ? largeJson : req.path === ATTENDANCE_UPLOAD_PATH ? mediumJson : smallJson)(
      req,
      res,
      next,
    );
  });
  app.use(cookieParser());

  // A general limit for everything; the sign-in routes add a stricter one (auth.routes.ts).
  app.use(
    '/api',
    rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }),
  );
  // Writes must come from our own website (the CSRF token check is added per route, after requireAuth).
  app.use('/api', requireSameOrigin);
  app.use('/api', refuseNullCharacters);

  // Feature routes. Each feature adds one line here.
  app.use('/api/health', healthRouter);
  // First lock on "sign in as": these routes don't exist outside development and tests.
  if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') {
    app.use('/api/auth/dev', devSignInRouter);
  }
  app.use('/api/auth', authRouter);
  app.use('/api/bootstrap', bootstrapRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/holidays', holidaysRouter);
  app.use('/api/divisions', divisionsRouter);
  app.use('/api/oic', oicRouter);
  app.use('/api/employees', employeesRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/applications', applicationsRouter);
  app.use('/api/credits', creditsRouter);
  app.use('/api/schedules', schedulesRouter);
  app.use('/api/signatures', signaturesRouter);
  app.use('/api/calendar', calendarRouter);
  app.use('/api/import', importRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/dtr', dtrRouter);
  app.use('/api/records', recordsRouter);
  app.use('/api/audit', auditRouter);
  app.use(GAS_IMPORT_PATH, gasImportRouter);

  // These two must stay last: anything not matched above is a 404, and errors end up here.
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
