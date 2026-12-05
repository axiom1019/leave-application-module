/*
 * What one GAS import run carries along: the transaction, the report (rows imported and skipped per
 * tab), and the id maps. A GAS person or division already in the new database under another id (the
 * same email, or the same division code) keeps the new id, and every reference is pointed at it.
 */
import type { ZodError } from 'zod';
import type { Db } from '../audit/audit.service';
import { rows, type Row, type TableName } from './gasExport.schema';

export interface Skipped {
  table: TableName;
  id: string;
  reason: string;
}

export interface ImportReport {
  exportedAt: string;
  exportedBy: string;
  counts: Record<TableName, number>;
  skipped: Skipped[];
}

export interface Run {
  tx: Db;
  report: ImportReport;
  employees: Map<string, string>;
  divisions: Map<string, string>;
  applications: Set<string>;
}

const ID_COLUMN: Record<TableName, string> = {
  Divisions: 'division_id',
  Employees: 'employee_id',
  Holidays: 'date',
  Settings: 'key',
  Applications: 'application_id',
  Signatures: 'signature_id',
  OicAssignments: 'assignment_id',
  LeaveCredits: 'employee_id',
  CocEntries: 'entry_id',
  ScheduleChanges: 'entry_id',
  Tardiness: 'entry_id',
  AuditLog: 'log_id',
};

export function skip(run: Run, table: TableName, raw: Record<string, unknown>, reason: string): void {
  const id = raw[ID_COLUMN[table]];
  run.report.skipped.push({ table, id: typeof id === 'string' ? id : '(no id)', reason });
}

function firstIssue(error: ZodError): string {
  const issue = error.issues[0];
  if (issue === undefined) {
    return 'invalid row';
  }
  return `${issue.path.join('.') || 'row'}: ${issue.message}`;
}

/** Checks each row of a tab; rows that fail are added to the report as skipped. */
export function checked<T extends TableName>(
  run: Run,
  table: T,
  list: Record<string, unknown>[],
): { raw: Record<string, unknown>; row: Row<T> }[] {
  const out: { raw: Record<string, unknown>; row: Row<T> }[] = [];
  for (const raw of list) {
    const result = rows[table].safeParse(raw);
    if (result.success) {
      out.push({ raw, row: result.data as Row<T> });
    } else {
      skip(run, table, raw, firstIssue(result.error));
    }
  }
  return out;
}

/** A Drive file id from the GAS app as a storage key the new app can read (storage.service.ts). */
export function driveKey(fileId: string): string | null {
  return /^[A-Za-z0-9_-]{10,}$/.test(fileId) ? `gdrive:${fileId}` : null;
}

export const done = (run: Run, table: TableName) => {
  run.report.counts[table] += 1;
};
