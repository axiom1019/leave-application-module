/*
 * The append-only audit log: every action is written down and can only be read, never changed.
 */
import { z } from 'zod';

/** GET /api/audit?entityId=...&limit=... */
export const auditQuery = z.object({
  entityId: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export interface AuditDto {
  at: string;
  actor: string;
  action: string;
  entityId: string;
  detail: string;
}
