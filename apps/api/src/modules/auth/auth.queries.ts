/*
 * Every database read and write that sign-in needs, in one place. auth.service.ts holds the rules and
 * calls these; tests replace this file with fakes, so the rules can be tested without PostgreSQL.
 */
import { prisma } from '../../lib/prisma';
import type { EmployeeWithDivision } from './auth.types';

// ---------- Employees ----------

export function findEmployeeByEmail(email: string): Promise<EmployeeWithDivision | null> {
  return prisma.employee.findUnique({ where: { email }, include: { division: true } });
}

export function findEmployeeByGoogleSubject(subject: string): Promise<EmployeeWithDivision | null> {
  return prisma.employee.findUnique({ where: { googleSubject: subject }, include: { division: true } });
}

export function findEmployeeById(id: string): Promise<EmployeeWithDivision | null> {
  return prisma.employee.findUnique({ where: { id }, include: { division: true } });
}

export async function saveGoogleSubject(employeeId: string, subject: string): Promise<void> {
  await prisma.employee.update({ where: { id: employeeId }, data: { googleSubject: subject } });
}

// ---------- Sign-in codes ----------

export interface NewCode {
  email: string;
  codeHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}

/**
 * Saves a code unless this address already has `limit` codes since `since`; says whether it was saved.
 * Requests for one address wait for each other (a lock held until the save is done), so requests sent at
 * the same moment can't all see "still under the limit".
 */
export function createCodeWithinLimit(code: NewCode, since: Date, limit: number): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('sign_in_code:' || ${code.email}, 0))`;
    const sent = await tx.signInCode.count({ where: { email: code.email, createdAt: { gte: since } } });
    if (sent >= limit) {
      return false;
    }
    await tx.signInCode.create({ data: code });
    return true;
  });
}

/**
 * Uses up one try on the newest code for this address that is unused, not expired and has tries left,
 * and says whether the guess was right. A right guess also marks the code used. Counting and checking
 * happen in one UPDATE: PostgreSQL locks the row and checks the outer WHERE again after any wait, so
 * guesses sent at the same moment can't share a try, and one code can't sign in twice.
 */
export async function tryCode(
  email: string,
  codeHash: string,
  now: Date,
  maxAttempts: number,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ matched: boolean }[]>`
    UPDATE sign_in_codes
    SET attempts = attempts + 1,
        used_at = CASE WHEN code_hash = ${codeHash} THEN ${now}::timestamptz END
    WHERE id = (
        SELECT id FROM sign_in_codes
        WHERE email = ${email} AND used_at IS NULL AND expires_at > ${now}::timestamptz
          AND attempts < ${maxAttempts}
        ORDER BY created_at DESC
        LIMIT 1
      )
      AND used_at IS NULL
      AND attempts < ${maxAttempts}
    RETURNING used_at IS NOT NULL AS matched`;
  return rows[0]?.matched ?? false;
}

// ---------- Sessions ----------

export interface NewSession {
  employeeId: string;
  tokenHash: string;
  csrfToken: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

export async function createSession(session: NewSession): Promise<void> {
  await prisma.session.create({ data: session });
}

export function findSessionByTokenHash(tokenHash: string) {
  return prisma.session.findUnique({
    where: { tokenHash },
    include: { employee: { include: { division: true } } },
  });
}

export async function revokeSession(sessionId: string, at: Date): Promise<void> {
  await prisma.session.update({ where: { id: sessionId }, data: { revokedAt: at } });
}
