/*
 * Reading the audit log for HR and the administrator, ported from the GAS app's listAudit: the newest
 * entries first (200 unless asked), optionally only those about one record.
 */
import { manilaDateTime, type AuditDto } from '@leave/shared';
import { prisma } from '../../lib/prisma';

export async function listAudit(entityId: string | undefined, limit = 200): Promise<AuditDto[]> {
  const rows = await prisma.auditLog.findMany({
    where: entityId ? { entityId } : {},
    orderBy: [{ at: 'desc' }, { id: 'desc' }],
    take: limit,
  });
  return rows.map((row) => ({
    at: manilaDateTime(row.at.getTime()),
    actor: row.actorEmail,
    action: row.action,
    entityId: row.entityId,
    detail: JSON.stringify(row.detail ?? {}),
  }));
}
