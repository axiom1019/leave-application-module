/*
 * Every request gets an id (see app.ts). Error responses and log lines carry it, so when a user
 * reports "it said request abc123", you can find that exact request in the logs.
 */
import type { Request } from 'express';

export function requestIdOf(req: Request): string {
  const id = (req as { id?: unknown }).id;
  if (id === undefined || id === null) {
    return 'unknown';
  }
  return String(id);
}
