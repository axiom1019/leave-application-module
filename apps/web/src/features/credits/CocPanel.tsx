/*
 * A person's COC entries (HR's credits page): earned overtime and hours HR deducted, with the date each
 * lapses. HR can add either kind, or remove an entry to undo it.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatLongDate, manilaDate, type SaveCocInput } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { creditKeys, deleteCoc, getCoc, saveCoc } from './credits.api';

export function CocPanel({ employeeId, canManage }: { employeeId: string; canManage: boolean }) {
  const list = useQuery({ queryKey: creditKeys.coc(employeeId), queryFn: () => getCoc(employeeId) });
  const [form, setForm] = useState<SaveCocInput | null>(null);
  const close = () => setForm(null);
  const { mutation, fieldErrors } = useSave(
    creditKeys.all,
    (input: SaveCocInput) => saveCoc(employeeId, input),
    close,
  );
  const remove = useSave(creditKeys.all, deleteCoc, () => undefined);
  const start = (kind: 'EARNED' | 'DEDUCTED') =>
    setForm({ earnedOn: manilaDate(Date.now()), hours: 8, reference: '', kind });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">COC (for CTO)</h2>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => start('EARNED')}>
              Add COC
            </Button>
            <Button variant="secondary" onClick={() => start('DEDUCTED')}>
              Deduct CTO hours
            </Button>
          </div>
        )}
      </div>
      <ErrorNote error={list.error ?? remove.mutation.error} />
      <DataTable
        columns={[
          { header: 'Date', cell: (row) => formatLongDate(row.earnedOn) },
          { header: 'Kind', cell: (row) => (row.kind === 'EARNED' ? 'Earned' : 'Deducted') },
          { header: 'Hours', cell: (row) => row.hours },
          { header: 'Left', cell: (row) => (row.kind === 'EARNED' ? row.remainingHours : '') },
          { header: 'Lapses on', cell: (row) => (row.expiresOn ? formatLongDate(row.expiresOn) : '') },
          { header: 'Reference', cell: (row) => row.reference },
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
        emptyText="No COC recorded."
      />
      <Modal
        title={form?.kind === 'DEDUCTED' ? 'Deduct CTO hours' : 'Add COC'}
        open={form !== null}
        onClose={close}
      >
        {form && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(form);
            }}
          >
            <TextField
              label={form.kind === 'DEDUCTED' ? 'Date the CTO was taken' : 'Date the overtime was rendered'}
              type="date"
              required
              value={form.earnedOn}
              onChange={(e) => setForm({ ...form, earnedOn: e.target.value })}
              error={fieldErrors.earnedOn}
            />
            <TextField
              label="Hours"
              type="number"
              step="0.5"
              min="0.5"
              required
              value={form.hours}
              onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })}
              error={fieldErrors.hours}
            />
            <TextField
              label="Reference or reason"
              required
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              error={fieldErrors.reference}
            />
            <ErrorNote error={mutation.error} />
            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending}>
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
