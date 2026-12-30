/*
 * The append-only audit log: every action is written down and can only be read, never changed.
 */
import { z } from 'zod';

/** GET /api/audit?entityId=...&limit=... */
export const auditQuery = z.object({
  // PostgreSQL text can't hold a null character (%00 in the address): refuse it here, not as a server error.
  entityId: z
    .string()
    .max(64)
    .refine((value) => !value.includes('\0'), 'The record number has a character that is not allowed.')
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export interface AuditDto {
  at: string;
  actor: string;
  action: string;
  entityId: string;
  detail: string;
}
