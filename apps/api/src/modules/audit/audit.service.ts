/*
 * Writes one row to the audit log (who did what, when, from which request). The database refuses to
 * change or delete these rows, so the log can be trusted later. Every write in the app calls this,
 * inside the same transaction as the change, so a change and its log entry are saved together.
 */
import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import type { Actor } from '../../lib/actor';
import { prisma } from '../../lib/prisma';
import { requestIdOf } from '../../lib/requestId';

/** The database client, or the transaction a service is running in. */
export type Db = Prisma.TransactionClient;

export interface AuditEntry {
  actorId: string | null;
  actorEmail: string;
  action: string;
  entityId?: string;
  detail?: Record<string, unknown>;
}

export async function writeAuditEntry(db: Db, requestId: string, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: entry.actorId,
      actorEmail: entry.actorEmail,
      action: entry.action,
      entityId: entry.entityId ?? '',
      detail: (entry.detail ?? {}) as Prisma.InputJsonValue,
      requestId,
    },
  });
}

/** Sign-in routes: the person is known from the result, not from req.auth. */
export async function writeAudit(req: Request, entry: AuditEntry): Promise<void> {
  await writeAuditEntry(prisma, requestIdOf(req), entry);
}

/** Most services: "this actor did this action to this record". */
export async function audit(
  db: Db,
  actor: Actor,
  action: string,
  entityId: string,
  detail: Record<string, unknown> = {},
): Promise<void> {
  await writeAuditEntry(db, actor.requestId, {
    actorId: actor.employee.id,
    actorEmail: actor.employee.email,
    action,
    entityId,
    detail,
  });
}
