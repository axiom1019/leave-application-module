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

export interface CodeRow {
  id: string;
  codeHash: string;
  attempts: number;
}

export function countCodesSince(email: string, since: Date): Promise<number> {
  return prisma.signInCode.count({ where: { email, createdAt: { gte: since } } });
}

export async function createCode(email: string, codeHash: string, expiresAt: Date, usedAt: Date | null) {
  await prisma.signInCode.create({ data: { email, codeHash, expiresAt, usedAt } });
}

/** The newest code for this address that is unused, not expired, and still has tries left. */
export function newestUsableCode(email: string, now: Date, maxAttempts: number): Promise<CodeRow | null> {
  return prisma.signInCode.findFirst({
    where: { email, usedAt: null, expiresAt: { gt: now }, attempts: { lt: maxAttempts } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, codeHash: true, attempts: true },
  });
}

export async function addWrongAttempt(codeId: string): Promise<void> {
  await prisma.signInCode.update({ where: { id: codeId }, data: { attempts: { increment: 1 } } });
}

export async function markCodeUsed(codeId: string, at: Date): Promise<void> {
  await prisma.signInCode.update({ where: { id: codeId }, data: { usedAt: at } });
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
