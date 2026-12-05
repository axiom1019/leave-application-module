/*
 * The sign-in rules (copied from the GAS app's services/auth.ts). Two ways in: Google, for dhsud.gov.ph
 * accounts, or a 6-digit code emailed to the address HR registered. Only ACTIVE employees get in.
 * Codes and session tokens are never stored as they are, only their SHA-256 hashes.
 */
import type { Request } from 'express';
import { CODE_MAX_ATTEMPTS, CODE_MAX_SENDS_PER_HOUR, CODE_MINUTES } from '@leave/shared';
import { env } from '../../config/env';
import { randomToken, safeEqual, sha256Hex, sixDigitCode } from '../../lib/crypto';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { writeAudit } from '../audit/audit.service';
import { sendMail } from '../notify/mail.service';
import * as queries from './auth.queries';
import type { AuthContext, EmployeeWithDivision } from './auth.types';
import { verifyGoogleCredential, type GoogleVerifier } from './googleVerifier';
import { startSession, type StartedSession } from './session';

export interface SignInResult {
  employee: EmployeeWithDivision;
  session: StartedSession;
}

const ONE_HOUR_MS = 60 * 60 * 1000;

function codeHashOf(email: string, code: string): string {
  return sha256Hex(`${email}:${code}`);
}

function domainOf(email: string): string {
  return email.slice(email.lastIndexOf('@') + 1).toLowerCase();
}

// ---------- Google ----------

const notRegistered = () =>
  new AppError(
    'FORBIDDEN',
    'This Google account is not registered for this system. Ask HR to register you, or sign in with an emailed code.',
  );

/** Finds the employee for a Google account: by Google's account id once linked, otherwise by email. */
async function employeeForGoogle(subject: string, email: string): Promise<EmployeeWithDivision | null> {
  const linked = await queries.findEmployeeByGoogleSubject(subject);
  if (linked !== null) {
    return linked;
  }
  const byEmail = await queries.findEmployeeByEmail(email);
  if (byEmail === null) {
    return null;
  }
  // This address is already linked to a different Google account: don't let a second one in.
  if (byEmail.googleSubject !== null && byEmail.googleSubject !== subject) {
    return null;
  }
  return byEmail;
}

export async function signInWithGoogle(
  credential: string,
  req: Request,
  verify: GoogleVerifier = verifyGoogleCredential,
): Promise<SignInResult> {
  let identity;
  try {
    identity = await verify(credential);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.warn({ err: error }, 'Google token was refused');
    throw new AppError('UNAUTHENTICATED', 'Google sign-in failed. Please try again.');
  }

  if (!identity.emailVerified) {
    throw notRegistered();
  }
  if (domainOf(identity.email) !== env.GOVMAIL_DOMAIN) {
    throw new AppError(
      'FORBIDDEN',
      `Google sign-in is for @${env.GOVMAIL_DOMAIN} accounts. Sign in with an emailed code instead.`,
    );
  }

  const employee = await employeeForGoogle(identity.subject, identity.email);
  if (employee === null || !employee.isActive) {
    throw notRegistered();
  }
  if (employee.googleSubject === null) {
    await queries.saveGoogleSubject(employee.id, identity.subject);
  }

  const session = await startSession(employee.id, req);
  await writeAudit(req, {
    actorId: employee.id,
    actorEmail: employee.email,
    action: 'SIGN_IN_GOOGLE',
    entityId: employee.id,
  });
  return { employee, session };
}

// ---------- Emailed code ----------

/**
 * Sends a sign-in code if the address belongs to an active employee. The answer is the same either
 * way, so this screen can't be used to find out who is registered.
 */
export async function requestCode(email: string): Promise<{ sent: true }> {
  const now = Date.now();
  const sentThisHour = await queries.countCodesSince(email, new Date(now - ONE_HOUR_MS));
  if (sentThisHour >= CODE_MAX_SENDS_PER_HOUR) {
    throw new AppError(
      'RATE_LIMITED',
      'Too many codes were requested for this address. Try again in an hour.',
    );
  }

  const employee = await queries.findEmployeeByEmail(email);
  if (employee === null || !employee.isActive) {
    // Record the request with a code that can never be used, so unregistered addresses hit the same
    // hourly limit as registered ones (otherwise the limit would give away who is registered).
    await queries.createCode(email, sha256Hex(randomToken(32)), new Date(now), new Date(now));
    logger.info('Sign-in code requested for an address that is not an active employee');
    return { sent: true };
  }

  const code = sixDigitCode();
  const expiresAt = new Date(now + CODE_MINUTES * 60 * 1000);
  await queries.createCode(email, codeHashOf(email, code), expiresAt, null);
  try {
    await sendMail(
      email,
      `Your sign-in code: ${code}`,
      `Your code for the Online Application for Leave is ${code}.\n\nIt works for ${CODE_MINUTES} minutes. If you did not try to sign in, you can ignore this email.`,
    );
  } catch (error) {
    logger.error({ err: error }, 'Could not send the sign-in code');
    throw new AppError('BUSY', 'The system cannot send email right now. Try again later or ask HR.');
  }
  return { sent: true };
}

const wrongCode = () =>
  new AppError('VALIDATION', 'That code is wrong or has expired. Request a new code.', [
    { path: 'code', message: 'Wrong or expired code' },
  ]);

export async function verifyCode(email: string, code: string, req: Request): Promise<SignInResult> {
  const now = new Date();
  const saved = await queries.newestUsableCode(email, now, CODE_MAX_ATTEMPTS);
  if (saved === null) {
    throw wrongCode();
  }
  // A wrong code uses up one try; after CODE_MAX_ATTEMPTS tries newestUsableCode no longer finds it.
  if (!safeEqual(saved.codeHash, codeHashOf(email, code))) {
    await queries.addWrongAttempt(saved.id);
    throw wrongCode();
  }
  await queries.markCodeUsed(saved.id, now);

  const employee = await queries.findEmployeeByEmail(email);
  if (employee === null || !employee.isActive) {
    throw wrongCode();
  }

  const session = await startSession(employee.id, req);
  await writeAudit(req, {
    actorId: employee.id,
    actorEmail: employee.email,
    action: 'SIGN_IN_CODE',
    entityId: employee.id,
  });
  return { employee, session };
}

// ---------- Sign out ----------

export async function signOut(auth: AuthContext, req: Request): Promise<void> {
  await queries.revokeSession(auth.sessionId, new Date());
  await writeAudit(req, {
    actorId: auth.employee.id,
    actorEmail: auth.employee.email,
    action: 'SIGN_OUT',
    entityId: auth.employee.id,
  });
}
