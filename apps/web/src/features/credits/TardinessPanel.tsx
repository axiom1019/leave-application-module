/*
 * A regular employee's late and undertime by month (HR's credits page), and the VL each takes
 * (minutes / 480). HR can record a month or remove an entry.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { manilaDate, type SaveTardinessInput } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { creditKeys, days, deleteTardiness, getTardiness, saveTardiness } from './credits.api';

export function TardinessPanel({ employeeId, canManage }: { employeeId: string; canManage: boolean }) {
  const list = useQuery({
    queryKey: creditKeys.tardiness(employeeId),
    queryFn: () => getTardiness(employeeId),
  });
  const [form, setForm] = useState<SaveTardinessInput | null>(null);
  const close = () => setForm(null);
  const { mutation, fieldErrors } = useSave(
    creditKeys.all,
    (input: SaveTardinessInput) => saveTardiness(employeeId, input),
    close,
  );
  const remove = useSave(creditKeys.all, deleteTardiness, () => undefined);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Late and undertime</h2>
        {canManage && (
          <Button
            variant="secondary"
            onClick={() => setForm({ month: manilaDate(Date.now()).slice(0, 7), minutes: 0, remarks: '' })}
          >
            Record a month
          </Button>
        )}
      </div>
      <ErrorNote error={list.error ?? remove.mutation.error} />
      <DataTable
        columns={[
          { header: 'Month', cell: (row) => row.month },
          { header: 'Minutes', cell: (row) => row.minutes, numeric: true },
          { header: 'VL taken', cell: (row) => days(row.days), numeric: true },
          { header: 'Remarks', cell: (row) => row.remarks },
          {
            header: ' ',
            cell: (row) =>
              canManage ? (
                <Button variant="secondary" onClick={() => remove.mutation.mutate(row.entryId)}>
                  Remove
                </Button>
              ) : null,
          },
        ]}
        rows={list.data ?? []}
        rowKey={(row) => row.entryId}
        emptyText="None recorded."
      />
      <Modal title="Record late and undertime" open={form !== null} onClose={close}>
        {form && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(form);
            }}
          >
            <TextField
              label="Month"
              type="month"
              required
              value={form.month}
              onChange={(e) => setForm({ ...form, month: e.target.value })}
              error={fieldErrors.month}
            />
            <TextField
              label="Total minutes late and undertime"
              type="number"
              min="1"
              step="1"
              required
              value={form.minutes || ''}
              onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) })}
              error={fieldErrors.minutes}
              hint="1 hour 44 minutes is 104 minutes"
            />
            <TextField
              label="Remarks"
              value={form.remarks ?? ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
            <ErrorNote error={mutation.error} />
            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending}>
                Record late and undertime
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
