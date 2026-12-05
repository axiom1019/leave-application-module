/*
 * "Import staff and leave credits" (HR and the administrator), ported from the GAS app's ImportPage:
 * choose a CSV, see a preview (nothing saved), then import. People are matched by email.
 */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { parseCsv, type ImportRowResult, type ImportStaffRow } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { downloadText } from '../../lib/download';
import { importStaff } from './import.api';
import { COLUMNS, templateCsv, toRows } from './importColumns';
import { ImportResults } from './ImportResults';

export function ImportStaffPage() {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ImportStaffRow[]>([]);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(false);
  const check = useMutation({ mutationFn: (list: ImportStaffRow[]) => importStaff(list, false) });
  const apply = useMutation({ mutationFn: () => importStaff(rows, true), onSuccess: () => setDone(true) });

  const load = async (file: File) => {
    setProblem('');
    setDone(false);
    check.reset();
    apply.reset();
    setFileName(file.name);
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setProblem(
        'Save the sheet as CSV first (Excel: File → Save As → CSV; Google Sheets: File → Download → CSV), then choose that file.',
      );
      return;
    }
    const parsed = toRows(parseCsv(await file.text()));
    setRows(parsed.rows);
    setUnknown(parsed.unknown);
    if (parsed.rows.length === 0) {
      setProblem('No rows found under the header row.');
      return;
    }
    check.mutate(parsed.rows);
  };

  const shown: ImportRowResult[] | undefined = done ? apply.data : check.data;
  const count = (action: ImportRowResult['action']) =>
    (shown ?? []).filter((r) => r.action === action).length;
  const ready = count('ADD') + count('UPDATE');

  return (
    <AppShell title="Import staff and leave credits">
      <p className="text-sm text-muted">
        Register many people and their leave card balances from one spreadsheet. People are matched by email:
        existing ones are updated (their roles stay), new ones are added. You see a preview first; nothing is
        saved until you click Import.
      </p>
      <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
            Choose CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void load(file);
                }
                e.target.value = '';
              }}
            />
          </label>
          <Button
            variant="secondary"
            onClick={() => downloadText(templateCsv(), 'staff-import-template.csv')}
          >
            Download the template
          </Button>
          {fileName && <span className="text-sm text-muted break-all">{fileName}</span>}
        </div>
        <p className="text-sm text-muted">
          Columns: {COLUMNS.map((c) => c.header).join(', ')}. Division can be the code (AFD, HREDRD, HOACDD,
          ELUPDD, PHSD, LEGAL, ORD) or the name. Blank cells keep what is on record. A VL/SL balance needs its
          &quot;as of&quot; date.
        </p>
      </section>
      {problem && <p className="text-sm text-danger">{problem}</p>}
      <ErrorNote error={check.error ?? apply.error} />
      {unknown.length > 0 && (
        <p className="rounded-md border border-line bg-amber-50 p-3 text-sm">
          These columns were not recognised and are ignored: {unknown.join(', ')}.
        </p>
      )}
      {check.isPending && (
        <p className="text-sm text-muted" role="status">
          Checking the file…
        </p>
      )}
      {shown && (
        <>
          <p className="rounded-md bg-blue-50 p-3 text-sm text-blue-900" role="status">
            {done ? 'Imported: ' : 'Preview: '}
            <b>{count('ADD')}</b> to add, <b>{count('UPDATE')}</b> to update
            {count('ERROR') > 0 && (
              <>
                , <b>{count('ERROR')}</b> with problems (skipped)
              </>
            )}
            .
            {!done &&
              ' Fix the problem rows in your sheet and choose the file again, or import the rest now.'}
          </p>
          <ImportResults rows={shown} done={done} />
          {!done && (
            <div className="flex justify-end">
              <Button disabled={apply.isPending || ready === 0} onClick={() => apply.mutate()}>
                {apply.isPending ? 'Importing…' : `Import ${ready} ${ready === 1 ? 'person' : 'people'}`}
              </Button>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
