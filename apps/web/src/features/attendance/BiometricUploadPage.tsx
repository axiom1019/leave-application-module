/*
 * "Upload biometrics" (HR and the administrator): choose the report exported from the ZKTeco device
 * (.xls, or a CSV of it), check who each AC-No. is, then save. Nothing is saved until "Save".
 *
 * The file is read here in the browser (readXls / readBiometricTable from @leave/shared); only its rows
 * go to the API. An AC-No. nobody has yet gets a suggested person by name; HR can change any choice, or
 * choose "Add as new person" to create them from the device name (placeholder email, ORD).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  NEW_PERSON,
  parseCsv,
  readBiometricTable,
  readXls,
  XlsReadError,
  type AttendanceUploadResult,
  type BiometricPersonPreview,
  type BiometricRow,
  isDtrOfficer,
} from '@leave/shared';
import { useRoles } from '../auth/useAuth';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { adminKeys, getEmployees } from '../admin/admin.api';
import { attendanceKeys, getUploads, uploadAttendance } from './attendance.api';

function MatchBadge({ person, choice }: { person: BiometricPersonPreview; choice: string }) {
  if (choice === '') {
    return <span className="tag danger">Skipped</span>;
  }
  if (choice === NEW_PERSON || person.match === 'NEW') {
    return <span className="tag info">New person</span>;
  }
  if (person.match === 'LINKED' && choice === person.employeeId) {
    return <span className="tag ok">Linked</span>;
  }
  if (person.match === 'SUGGESTED' && choice === person.employeeId) {
    return <span className="tag warn">Suggested: check</span>;
  }
  return <span className="tag info">Picked</span>;
}

/** The .xls straight from the device, or a CSV of it. */
async function readFile(file: File): Promise<{ rows: BiometricRow[]; problems: string[] }> {
  if (/\.(csv|txt)$/i.test(file.name)) {
    return readBiometricTable(parseCsv(await file.text()));
  }
  try {
    return readBiometricTable(readXls(new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    if (error instanceof XlsReadError) {
      return { rows: [], problems: [error.message] };
    }
    throw error;
  }
}

export function BiometricUploadPage() {
  const roles = useRoles();
  // The DTR officer uploads; the viewer only sees the uploads. Adding staff is the administrator's job.
  const canUpload = isDtrOfficer(roles);
  const canAddPeople = roles.has('ADMIN');
  const queryClient = useQueryClient();
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<BiometricRow[]>([]);
  const [fileProblems, setFileProblems] = useState<string[]>([]);
  /** AC-No. → chosen employee id ('' = skip). */
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [result, setResult] = useState<AttendanceUploadResult | null>(null);

  const employees = useQuery({ queryKey: adminKeys.employees, queryFn: getEmployees });
  const uploads = useQuery({ queryKey: attendanceKeys.uploads, queryFn: getUploads });
  const options = useMemo(
    () =>
      (employees.data ?? [])
        .filter((e) => e.isActive)
        .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
        .map((e) => ({ value: e.employeeId, label: `${e.lastName}, ${e.firstName}` })),
    [employees.data],
  );

  const toInput = (list: BiometricRow[]) => list.map(({ line: _line, ...r }) => r);
  const check = useMutation({
    mutationFn: (read: { name: string; list: BiometricRow[] }) =>
      uploadAttendance({ apply: false, fileName: read.name, rows: toInput(read.list), links: [] }),
    onSuccess: (data) => {
      setResult(data);
      setChoices(Object.fromEntries(data.people.map((p) => [p.acNo, p.employeeId ?? ''])));
    },
  });
  const save = useMutation({
    mutationFn: () =>
      uploadAttendance({
        apply: true,
        fileName,
        rows: toInput(rows),
        links: Object.entries(choices).map(([acNo, id]) => ({ acNo, employeeId: id === '' ? null : id })),
      }),
    onSuccess: async (data) => {
      setResult(data);
      await queryClient.invalidateQueries({ queryKey: attendanceKeys.uploads });
      await queryClient.invalidateQueries({ queryKey: adminKeys.employees });
    },
  });

  const load = async (file: File) => {
    check.reset();
    save.reset();
    setResult(null);
    setChoices({});
    setFileName(file.name);
    const read = await readFile(file);
    setRows(read.rows);
    setFileProblems(read.problems);
    if (read.rows.length > 0) {
      check.mutate({ name: file.name, list: read.rows });
    }
  };

  const saved = result?.saved === true;
  const people = result?.people ?? [];
  const chosenIds = Object.values(choices).filter((id) => id !== '' && id !== NEW_PERSON);
  const skipped = people.filter((p) => (choices[p.acNo] ?? '') === '');
  const newCount = Object.values(choices).filter((id) => id === NEW_PERSON).length;
  const twice = new Set(chosenIds.filter((id, i) => chosenIds.indexOf(id) !== i));
  const linkedCount = people.filter((p) => (choices[p.acNo] ?? '') !== '').length;
  const toCheck = people.filter((p) => p.match === 'SUGGESTED' && choices[p.acNo] === p.employeeId).length;

  return (
    <AppShell
      title="Upload biometrics"
      description="Load the attendance report from the biometric device. Each AC-No. (the number on the device) is matched to a person; the first time, check the suggested matches. Nothing is saved until you click Save."
    >
      {canUpload && (
        <section className="card card-pad flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn primary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
              Choose report file
              <input
                type="file"
                accept=".xls,.csv,application/vnd.ms-excel,text/csv"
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
            {fileName && <span className="text-sm text-muted break-all">{fileName}</span>}
          </div>
          <p className="text-sm text-muted">
            Use the .xls the device software exports (columns AC-No., Name, Date, Timetable, Clock In, Clock
            Out). Uploading the same days again updates them; times the new file leaves blank are kept.
          </p>
        </section>
      )}

      {fileProblems.length > 0 && (
        <div className="notice">
          <p>
            {rows.length > 0
              ? `${fileProblems.length} line(s) could not be read and are left out:`
              : 'The file could not be read:'}
          </p>
          <ul className="list-disc pl-5 text-sm">
            {fileProblems.slice(0, 10).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <ErrorNote error={check.error ?? save.error} />
      {check.isPending && (
        <p className="text-sm text-muted" role="status">
          Checking the file…
        </p>
      )}

      {result && (
        <>
          <p className="notice info" role="status">
            {saved ? 'Saved: ' : 'Preview: '}
            {result.dateFrom === result.dateTo
              ? result.dateFrom
              : `${result.dateFrom} to ${result.dateTo}`}, <b>{people.length}</b> AC-No(s). in the file,{' '}
            <b>{linkedCount}</b> {saved ? 'saved' : 'linked to a person'}
            {people.length - linkedCount > 0 && (
              <>
                , <b>{people.length - linkedCount}</b> skipped
              </>
            )}
            .{!saved && toCheck > 0 && ` Check the ${toCheck} suggested match(es) before saving.`}
          </p>
          <DataTable
            rows={people}
            rowKey={(p) => p.acNo}
            columns={[
              { header: 'AC-No.', cell: (p) => p.acNo },
              { header: 'Name on the device', cell: (p) => p.nameInFile },
              {
                header: 'Person in the app',
                cell: (p) =>
                  saved ? (
                    p.employeeName || '—'
                  ) : (
                    <select
                      className="input"
                      aria-label={`Person for AC-No. ${p.acNo}`}
                      value={choices[p.acNo] ?? ''}
                      onChange={(e) => setChoices({ ...choices, [p.acNo]: e.target.value })}
                    >
                      <option value="">Skip (not in the app)</option>
                      {canAddPeople && (
                        <option value={NEW_PERSON}>+ Add as new person: {p.nameInFile}</option>
                      )}
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ),
              },
              {
                header: '',
                cell: (p) => (
                  <MatchBadge person={p} choice={saved ? (p.employeeId ?? '') : (choices[p.acNo] ?? '')} />
                ),
              },
              { header: 'Days', cell: (p) => `${p.daysWithPunches} of ${p.days} with punches` },
            ]}
          />
          {!saved && skipped.length > 0 && !canAddPeople && (
            <p className="text-sm text-muted">
              Someone is not in the app yet? Ask the system administrator to add them under People, then
              upload again.
            </p>
          )}
          {!saved && skipped.length > 0 && canAddPeople && (
            <div>
              <Button
                variant="secondary"
                onClick={() =>
                  setChoices({ ...choices, ...Object.fromEntries(skipped.map((p) => [p.acNo, NEW_PERSON])) })
                }
              >
                Add all {skipped.length} skipped as new people
              </Button>
            </div>
          )}
          {!saved && newCount > 0 && (
            <p className="text-sm text-muted">
              {newCount} new {newCount === 1 ? 'person' : 'people'} will be added from the device name, in
              ORD, with a placeholder email (they can't sign in yet). Fill in their email, division and
              position under People.
            </p>
          )}
          {twice.size > 0 && !saved && (
            <p className="text-sm text-danger">
              One person is picked for two AC-Nos. Pick one AC-No. per person.
            </p>
          )}
          {!saved && (
            <div className="flex justify-end">
              <Button
                disabled={save.isPending || linkedCount === 0 || twice.size > 0}
                onClick={() => save.mutate()}
              >
                {save.isPending
                  ? 'Saving…'
                  : `Save ${linkedCount} ${linkedCount === 1 ? 'person' : 'people'}`}
              </Button>
            </div>
          )}
        </>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Past uploads</h2>
        <ErrorNote error={uploads.error} />
        <DataTable
          rows={uploads.data ?? []}
          rowKey={(u) => u.uploadId}
          emptyText="No uploads yet. Choose the report file above to start."
          columns={[
            { header: 'Uploaded', cell: (u) => new Date(u.uploadedAt).toLocaleString('en-PH') },
            { header: 'By', cell: (u) => u.uploadedBy },
            { header: 'File', cell: (u) => u.fileName },
            {
              header: 'Dates',
              cell: (u) => (u.dateFrom === u.dateTo ? u.dateFrom : `${u.dateFrom} to ${u.dateTo}`),
            },
            { header: 'People', cell: (u) => u.people },
            { header: 'Days', cell: (u) => u.days },
          ]}
        />
      </section>
    </AppShell>
  );
}
