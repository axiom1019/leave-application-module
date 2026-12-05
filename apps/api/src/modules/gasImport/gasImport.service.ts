/*
 * Imports a GAS app export file (see gasExport.schema.ts) in one transaction: all of it or none of it.
 * Rows that fail their checks are skipped and listed with the reason; the rest are upserted by id, so
 * running the same file twice gives the same counts and changes nothing the second time. Used by
 * `npm run import:gas <file>` and the administrator's "Import from GAS" page.
 */
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { writeAuditEntry } from '../audit/audit.service';
import { exportFile, TABLES, type TableName } from './gasExport.schema';
import { importApplications, importAuditLog, importSignatures, moveCounters } from './gasImport.applications';
import type { ImportReport, Run } from './gasImport.context';
import {
  importDivisions,
  importEmployees,
  importHolidaysAndSettings,
  importPersonRecords,
} from './gasImport.people';

export type { ImportReport } from './gasImport.context';

export interface ImportedBy {
  actorId: string | null;
  actorEmail: string;
  requestId: string;
}

export async function importGasExport(raw: unknown, by: ImportedBy): Promise<ImportReport> {
  const parsed = exportFile.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new AppError('VALIDATION', issue?.message ?? 'This is not a GAS leave app export file.');
  }
  const file = parsed.data;
  const counts = Object.fromEntries(TABLES.map((t) => [t, 0])) as Record<TableName, number>;
  const report: ImportReport = {
    exportedAt: file.exportedAt,
    exportedBy: file.exportedBy,
    counts,
    skipped: [],
  };
  await prisma.$transaction(
    async (tx) => {
      const run: Run = { tx, report, employees: new Map(), divisions: new Map(), applications: new Set() };
      const chiefs = await importDivisions(run, file);
      await importEmployees(run, file, chiefs);
      await importHolidaysAndSettings(run, file);
      await importApplications(run, file);
      await importSignatures(run, file);
      await importPersonRecords(run, file);
      await importAuditLog(run, file);
      await moveCounters(run);
      await writeAuditEntry(tx, by.requestId, {
        actorId: by.actorId,
        actorEmail: by.actorEmail,
        action: 'IMPORT_GAS',
        entityId: 'gas-export',
        detail: { exportedAt: file.exportedAt, counts, skipped: report.skipped.length },
      });
    },
    { timeout: 10 * 60_000, maxWait: 30_000 },
  );
  return report;
}

/** The report as lines of text, for the command line. */
export function reportLines(report: ImportReport): string[] {
  const lines = [
    `Export made ${report.exportedAt}${report.exportedBy ? ` by ${report.exportedBy}` : ''}.`,
    '',
  ];
  for (const table of TABLES) {
    lines.push(`${table.padEnd(16)} ${String(report.counts[table]).padStart(6)} imported`);
  }
  lines.push('', `${report.skipped.length} row(s) skipped.`);
  for (const s of report.skipped) {
    lines.push(`  ${s.table} ${s.id}: ${s.reason}`);
  }
  return lines;
}
