/*
 * Writes one row to the audit log (who did what, when, from which request). The database refuses to
 * change or delete these rows, so the log can be trusted later. Read access comes in a later phase.
 */
import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requestIdOf } from '../../lib/requestId';

export interface AuditEntry {
  actorId: string | null;
  actorEmail: string;
  action: string;
  entityId?: string;
  detail?: Record<string, unknown>;
}

export async function writeAudit(req: Request, entry: AuditEntry): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: entry.actorId,
      actorEmail: entry.actorEmail,
      action: entry.action,
      entityId: entry.entityId ?? '',
      detail: (entry.detail ?? {}) as Prisma.InputJsonValue,
      requestId: requestIdOf(req),
    },
  });
}
