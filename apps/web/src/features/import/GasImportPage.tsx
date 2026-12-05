/*
 * "Import from GAS" (system administrator only): upload the JSON file the old GAS app's "Export data"
 * button saved. Same import as `npm run import:gas` (docs/migrate-from-gas.md): safe to run again;
 * shows the rows imported per table and every row skipped, with the reason.
 */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { apiFetch } from '../../lib/api';

interface ImportReport {
  exportedAt: string;
  exportedBy: string;
  counts: Record<string, number>;
  skipped: { table: string; id: string; reason: string }[];
}

const importGas = (file: unknown) =>
  apiFetch<ImportReport>('/admin/import-gas', { method: 'POST', body: file });

export function GasImportPage() {
  const [fileName, setFileName] = useState('');
  const [problem, setProblem] = useState('');
  const run = useMutation({ mutationFn: importGas });

  const load = async (file: File) => {
    setProblem('');
    run.reset();
    setFileName(file.name);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setProblem('That file is not JSON. Choose the file the GAS app saved in its "Data exports" folder.');
      return;
    }
    run.mutate(parsed);
  };

  const report = run.data;
  return (
    <AppShell title="Import from GAS">
      <p className="text-sm text-muted">
        Moves everything from the old Google Apps Script leave app into this one: staff, divisions,
        applications, signatures, credits, settings and the audit log. In the GAS app, open Setup → Settings
        and click Export data; download the file from the &quot;Data exports&quot; Drive folder and choose it
        here. Running the same file again changes nothing.
      </p>
      <section className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white p-4">
        <label className="inline-flex cursor-pointer items-center rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
          Choose export file (.json)
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            disabled={run.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void load(file);
              }
              e.target.value = '';
            }}
          />
        </label>
        {fileName && <span className="text-sm break-all text-muted">{fileName}</span>}
      </section>
      {problem && <p className="text-sm text-danger">{problem}</p>}
      <ErrorNote error={run.error} />
      {run.isPending && (
        <p className="text-sm text-muted" role="status">
          Importing… this can take a minute for a large file.
        </p>
      )}
      {report && (
        <>
          <p className="rounded-md bg-blue-50 p-3 text-sm text-blue-900" role="status">
            Imported the export made {report.exportedAt}
            {report.exportedBy ? ` by ${report.exportedBy}` : ''}. {report.skipped.length} row(s) skipped.
          </p>
          <DataTable
            rows={Object.entries(report.counts)}
            rowKey={([table]) => table}
            columns={[
              { header: 'Table', cell: ([table]) => table },
              { header: 'Rows imported', cell: ([, n]) => n },
            ]}
          />
          {report.skipped.length > 0 && (
            <DataTable
              rows={report.skipped}
              rowKey={(s) => `${s.table}-${s.id}-${s.reason}`}
              columns={[
                { header: 'Table', cell: (s) => s.table },
                { header: 'Row', cell: (s) => s.id },
                {
                  header: 'Why it was skipped',
                  cell: (s) => <span className="text-danger">{s.reason}</span>,
                },
              ]}
            />
          )}
        </>
      )}
    </AppShell>
  );
}
