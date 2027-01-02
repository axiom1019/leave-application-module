/*
 * Holidays (HR): leave on these dates is not counted as working days. The Philippine holidays that come
 * back every year are built in (Holy Week and National Heroes Day worked out per year); HR adds the
 * ones announced each year and local ones, renames any, and turns a yearly one off for a year when a
 * proclamation moves it.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatLongDate, isScheduleOfficer, type HolidayDto } from '@leave/shared';
import { useRoles } from '../auth/useAuth';
import { AddButton } from '../../components/ui/AddButton';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { adminKeys, deleteHoliday, getHolidays, saveHoliday } from './admin.api';
import { useSave } from './useSave';
import { SetupShell } from './SetupShell';

const blank: HolidayDto = { date: '', name: '', yearly: false, removed: false };

export function HolidaysPage() {
  // The schedule officer keeps the holidays; the viewer only looks (Ace, 2026-12-18).
  const canEdit = isScheduleOfficer(useRoles());
  const holidays = useQuery({ queryKey: adminKeys.holidays, queryFn: getHolidays });
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [editing, setEditing] = useState<HolidayDto | null>(null);
  const close = () => setEditing(null);
  const { mutation, fieldErrors } = useSave(
    adminKeys.holidays,
    (input: { date: string; name: string }) => saveHoliday({ date: input.date, name: input.name }),
    close,
  );
  const remove = useSave(adminKeys.holidays, deleteHoliday, close);
  const all = holidays.data ?? [];
  const years = [...new Set([...all.map((h) => h.date.slice(0, 4)), year])].sort();
  const shown = all.filter((h) => h.date.startsWith(`${year}-`));

  return (
    <SetupShell
      actions={canEdit ? <AddButton label="Add holiday" onClick={() => setEditing(blank)} /> : undefined}
    >
      <p className="muted small mb-3">
        Holidays marked <span className="tag">Every year</span> come back on their own each year (Holy Week
        and National Heroes Day are worked out for each year). Add by hand the ones announced each year
        (Chinese New Year, Eid&apos;l Fitr, Eid&apos;l Adha), other special days, and local holidays in
        Cagayan de Oro, as proclaimed. If a proclamation moves a yearly holiday, turn it off for that year and
        add the new date.
      </p>
      <div className="mb-3 max-w-40">
        <SelectField
          label="Year"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          options={years.map((y) => ({ value: y, label: y }))}
        />
      </div>
      <ErrorNote error={holidays.error ?? remove.mutation.error} />
      <DataTable
        columns={[
          { header: 'Date', cell: (row) => formatLongDate(row.date) },
          {
            header: 'Holiday',
            cell: (row) =>
              row.removed ? (
                <span className="muted">
                  <s>{row.name}</s> <span className="tag warn">Not a holiday in {year}</span>
                </span>
              ) : (
                <>
                  {row.name} {row.yearly && <span className="tag">Every year</span>}
                </>
              ),
          },
        ]}
        rows={shown}
        rowKey={(row) => row.date}
        emptyText={`No holidays in ${year}.`}
        emptyAction={canEdit && <AddButton label="Add holiday" onClick={() => setEditing(blank)} />}
        onRowClick={canEdit ? setEditing : undefined}
      />
      <Modal title={editing?.name ? 'Edit holiday' : 'Add holiday'} open={editing !== null} onClose={close}>
        {editing && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(editing, { onSuccess: () => setYear(editing.date.slice(0, 4)) });
            }}
          >
            {editing.removed && (
              <p className="muted small">
                This yearly holiday is turned off for {editing.date.slice(0, 4)}. Save to turn it back on.
              </p>
            )}
            <TextField
              label="Date"
              type="date"
              required
              value={editing.date}
              onChange={(e) => setEditing({ ...editing, date: e.target.value })}
              error={fieldErrors.date}
            />
            <TextField
              label="Name"
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              error={fieldErrors.name}
            />
            <ErrorNote error={mutation.error} />
            <div className="flex justify-between gap-2">
              {editing.name !== '' && !editing.removed && (
                <Button variant="danger" onClick={() => remove.mutation.mutate(editing.date)}>
                  {editing.yearly ? `Turn off for ${editing.date.slice(0, 4)}` : 'Remove'}
                </Button>
              )}
              <Button type="submit" disabled={mutation.isPending}>
                {editing.removed ? 'Turn back on' : 'Save holiday'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </SetupShell>
  );
}
