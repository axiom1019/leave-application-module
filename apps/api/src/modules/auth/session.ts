/*
 * Sessions: after a successful sign-in the browser gets a random token in an httpOnly cookie (page
 * scripts can't read it). The database keeps only a SHA-256 hash of it, plus a CSRF token the page
 * must send back on every write. A session ends after SESSION_HOURS, on sign-out, or when HR deactivates the person.
 */
import type { Request, Response } from 'express';
import { env } from '../../config/env';
import { randomToken, sha256Hex } from '../../lib/crypto';
import { createSession, findSessionByTokenHash } from './auth.queries';
import type { AuthContext } from './auth.types';

export const SESSION_COOKIE = 'leave_sid';

export interface StartedSession {
  token: string;
  csrfToken: string;
  expiresAt: Date;
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
}

export function setSessionCookie(res: Response, session: StartedSession): void {
  res.cookie(SESSION_COOKIE, session.token, { ...cookieOptions(), expires: session.expiresAt });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

/** Creates the session row for a person who just proved who they are. */
export async function startSession(employeeId: string, req: Request): Promise<StartedSession> {
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  const expiresAt = new Date(Date.now() + env.SESSION_HOURS * 60 * 60 * 1000);
  await createSession({
    employeeId,
    tokenHash: sha256Hex(token),
    csrfToken,
    expiresAt,
    ipAddress: req.ip ? req.ip.slice(0, 64) : null,
    userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
  });
  return { token, csrfToken, expiresAt };
}

/**
 * The signed-in person for this request, or null. Checks the database every time, so a session that
 * expired, was signed out, or belongs to someone HR deactivated stops working at once.
 */
export async function loadSession(req: Request): Promise<AuthContext | null> {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length < 32) {
    return null;
  }
  const session = await findSessionByTokenHash(sha256Hex(token));
  if (session === null) {
    return null;
  }
  if (session.revokedAt !== null) {
    return null;
  }
  if (session.expiresAt <= new Date()) {
    return null;
  }
  if (!session.employee.isActive) {
    return null;
  }
  return { sessionId: session.id, csrfToken: session.csrfToken, employee: session.employee };
}
