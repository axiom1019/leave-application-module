/*
 * API call for "Import staff and credits" (docs/api.md, "Calendar and import").
 */
import type { ImportRowResult, ImportStaffRow } from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const importStaff = (rows: ImportStaffRow[], apply: boolean) =>
  apiFetch<ImportRowResult[]>('/import/staff', { method: 'POST', body: { rows, apply } });
