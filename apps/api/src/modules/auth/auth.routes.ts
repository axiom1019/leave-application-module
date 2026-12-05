/*
 * Sign-in routes, all under /api/auth (docs/api.md lists them). Anyone may call me, google and code/*;
 * sign-out needs a session and the CSRF token. The sign-in routes have a stricter rate limit than the
 * rest of the API, and their answers are never cached.
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  PRIVACY_NOTICE,
  googleSignInInput,
  requestCodeInput,
  verifyCodeInput,
  type ApiErrorBody,
  type SessionDto,
} from '@leave/shared';
import { env } from '../../config/env';
import { requestIdOf } from '../../lib/requestId';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { requestCode, signInWithGoogle, signOut, verifyCode } from './auth.service';
import type { EmployeeWithDivision } from './auth.types';
import { buildMe } from './me.service';
import { clearSessionCookie, loadSession, setSessionCookie } from './session';

export const authRouter = Router();

authRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

/** 20 sign-in tries per 15 minutes from one address. */
export const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    const body: ApiErrorBody = {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many sign-in attempts. Wait 15 minutes and try again.',
        requestId: requestIdOf(req),
      },
    };
    res.status(429).json(body);
  },
});

interface SignedIn {
  employee: EmployeeWithDivision;
  csrfToken: string;
}

/** The answer to "who am I": the same shape for /me and right after every sign-in. */
export async function sessionDto(signedIn: SignedIn | null): Promise<SessionDto> {
  const privacy = {
    text: PRIVACY_NOTICE.text,
    approved: PRIVACY_NOTICE.approved,
    version: PRIVACY_NOTICE.version,
  };
  if (signedIn === null) {
    return { me: null, csrfToken: null, environment: env.NODE_ENV, privacy };
  }
  const me = await buildMe(signedIn.employee);
  return { me, csrfToken: signedIn.csrfToken, environment: env.NODE_ENV, privacy };
}

authRouter.get('/me', async (req, res) => {
  const auth = await loadSession(req);
  res.json(await sessionDto(auth));
});

authRouter.post('/google', signInLimiter, async (req, res) => {
  const input = googleSignInInput.parse(req.body);
  const result = await signInWithGoogle(input.credential, req);
  setSessionCookie(res, result.session);
  res.json(await sessionDto({ employee: result.employee, csrfToken: result.session.csrfToken }));
});

authRouter.post('/code/request', signInLimiter, async (req, res) => {
  const input = requestCodeInput.parse(req.body);
  res.json(await requestCode(input.email));
});

authRouter.post('/code/verify', signInLimiter, async (req, res) => {
  const input = verifyCodeInput.parse(req.body);
  const result = await verifyCode(input.email, input.code, req);
  setSessionCookie(res, result.session);
  res.json(await sessionDto({ employee: result.employee, csrfToken: result.session.csrfToken }));
});

authRouter.post('/sign-out', requireAuth, requireCsrf, async (req, res) => {
  if (req.auth !== undefined) {
    await signOut(req.auth, req);
  }
  clearSessionCookie(res);
  res.status(204).end();
});
