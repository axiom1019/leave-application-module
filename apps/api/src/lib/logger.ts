/*
 * The one logger for the whole API (pino). Use `logger.info(...)` / `logger.error(...)` instead of
 * console.log, so every line has a time, a level and the request id, and secrets are blanked out.
 */
import pino from 'pino';
import { env } from '../config/env';

function logLevel(): string {
  if (env.NODE_ENV === 'test') {
    return 'silent';
  }
  if (env.NODE_ENV === 'production') {
    return 'info';
  }
  return 'debug';
}

export const logger = pino({
  level: logLevel(),
  // Never write secrets into logs.
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
      '*.password',
      '*.token',
      '*.code',
      '*.credential',
    ],
    censor: '[REDACTED]',
  },
  // Easy-to-read coloured lines while developing; plain JSON lines in production.
  transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined,
});
