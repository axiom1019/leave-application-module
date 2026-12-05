/*
 * Holidays (HR): leave on these dates is not counted as working days. Add, rename or remove them.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatLongDate, type HolidayDto } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { AddButton } from '../../components/ui/AddButton';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { adminKeys, deleteHoliday, getHolidays, saveHoliday } from './admin.api';
import { useSave } from './useSave';

export function HolidaysPage() {
  const holidays = useQuery({ queryKey: adminKeys.holidays, queryFn: getHolidays });
  const [editing, setEditing] = useState<HolidayDto | null>(null);
  const close = () => setEditing(null);
  const { mutation, fieldErrors } = useSave(adminKeys.holidays, saveHoliday, close);
  const remove = useSave(adminKeys.holidays, deleteHoliday, close);

  return (
    <AppShell title="Holidays">
      <div className="flex justify-end">
        <AddButton label="Add holiday" onClick={() => setEditing({ date: '', name: '' })} />
      </div>
      <ErrorNote error={holidays.error ?? remove.mutation.error} />
      <DataTable
        columns={[
          { header: 'Date', cell: (row) => formatLongDate(row.date) },
          { header: 'Holiday', cell: (row) => row.name },
        ]}
        rows={holidays.data ?? []}
        rowKey={(row) => row.date}
        emptyText="No holidays yet."
        onRowClick={setEditing}
      />
      <Modal title={editing?.name ? 'Edit holiday' : 'Add holiday'} open={editing !== null} onClose={close}>
        {editing && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(editing);
            }}
          >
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
              {editing.name !== '' && (
                <Button variant="danger" onClick={() => remove.mutation.mutate(editing.date)}>
                  Remove
                </Button>
              )}
              <Button type="submit" disabled={mutation.isPending}>
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
