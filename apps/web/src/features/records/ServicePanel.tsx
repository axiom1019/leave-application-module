/*
 * The service record: every position held, newest first. The officer adds, corrects and removes lines.
 */
import { useState } from 'react';
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUSES,
  formatLongDate,
  type AppointmentStatus,
  type SaveServiceEntryInput,
  type ServiceEntryDto,
} from '@leave/shared';
import { AddButton } from '../../components/ui/AddButton';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { recordKeys, removeServiceEntry, saveServiceEntry } from './records.api';
import { FormButtons, RowButtons } from './RowButtons';

const BLANK: SaveServiceEntryInput = {
  dateFrom: '',
  dateTo: '',
  position: '',
  status: 'PERMANENT',
  salary: '',
  station: '',
  remarks: '',
};

export function ServicePanel({
  who,
  entries,
  canManage,
}: {
  who: string;
  entries: ServiceEntryDto[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<{ id: string | null; form: SaveServiceEntryInput } | null>(null);
  const save = useSave(
    recordKeys.all,
    (input: { id: string | null; form: SaveServiceEntryInput }) =>
      saveServiceEntry(who, input.id, input.form),
    () => setEditing(null),
  );
  const close = () => {
    setEditing(null);
    save.mutation.reset();
  };
  const remove = useSave(
    recordKeys.all,
    (entryId: string) => removeServiceEntry(who, entryId),
    () => undefined,
  );
  const form = editing?.form;
  const set = (change: Partial<SaveServiceEntryInput>) =>
    editing && setEditing({ ...editing, form: { ...editing.form, ...change } });

  return (
    <section className="flex flex-col gap-3">
      {canManage && (
        <div className="flex justify-end">
          <AddButton label="Add position" onClick={() => setEditing({ id: null, form: BLANK })} />
        </div>
      )}
      <ErrorNote error={remove.mutation.error} />
      <DataTable
        rows={entries}
        rowKey={(e) => e.entryId}
        emptyText="No service record yet."
        emptyAction={
          canManage && (
            <AddButton label="Add position" onClick={() => setEditing({ id: null, form: BLANK })} />
          )
        }
        columns={[
          { header: 'Position', cell: (e) => e.position },
          { header: 'From', cell: (e) => formatLongDate(e.dateFrom) },
          { header: 'To', cell: (e) => (e.dateTo === '' ? 'Present' : formatLongDate(e.dateTo)) },
          { header: 'Status', cell: (e) => APPOINTMENT_STATUS_LABELS[e.status] },
          { header: 'Salary', cell: (e) => e.salary, numeric: true },
          { header: 'Office', cell: (e) => e.station },
          { header: 'Remarks', cell: (e) => e.remarks },
          ...(canManage
            ? [
                {
                  header: ' ',
                  cell: (e: ServiceEntryDto) => (
                    <RowButtons
                      what={e.position}
                      busy={remove.mutation.isPending}
                      onEdit={() => {
                        const { entryId, ...rest } = e;
                        setEditing({ id: entryId, form: rest });
                      }}
                      onRemove={() => remove.mutation.mutate(e.entryId)}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      <Modal
        title={editing?.id ? 'Correct position' : 'Add position'}
        open={editing !== null}
        onClose={close}
      >
        {editing && form && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutation.mutate(editing);
            }}
          >
            <TextField
              label="Position"
              required
              maxLength={120}
              value={form.position}
              onChange={(e) => set({ position: e.target.value })}
              error={save.fieldErrors.position}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="From"
                type="date"
                required
                value={form.dateFrom}
                onChange={(e) => set({ dateFrom: e.target.value })}
                error={save.fieldErrors.dateFrom}
              />
              <TextField
                label="To"
                type="date"
                hint="Blank means up to the present"
                min={form.dateFrom}
                value={form.dateTo}
                onChange={(e) => set({ dateTo: e.target.value })}
                error={save.fieldErrors.dateTo}
              />
              <SelectField
                label="Status of appointment"
                value={form.status}
                onChange={(e) => set({ status: e.target.value as AppointmentStatus })}
                options={APPOINTMENT_STATUSES.map((s) => ({ value: s, label: APPOINTMENT_STATUS_LABELS[s] }))}
              />
              <TextField
                label="Salary"
                maxLength={30}
                hint="As on the appointment"
                value={form.salary}
                onChange={(e) => set({ salary: e.target.value })}
              />
            </div>
            <TextField
              label="Office or station"
              maxLength={120}
              value={form.station}
              onChange={(e) => set({ station: e.target.value })}
            />
            <TextField
              label="Remarks"
              maxLength={200}
              value={form.remarks}
              onChange={(e) => set({ remarks: e.target.value })}
            />
            <ErrorNote error={save.mutation.error} />
            <FormButtons saveLabel="Save position" onCancel={close} saving={save.mutation.isPending} />
          </form>
        )}
      </Modal>
    </section>
  );
}
