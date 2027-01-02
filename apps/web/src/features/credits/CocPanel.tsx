/*
 * A person's COC entries (HR's credits page): COC from overtime, COC hours entered as they are, and
 * hours HR deducted, with the date each lapses. HR records a day's overtime and the app works out the
 * COC (1 or 1.5 per hour, 2-hour minimum, 40 hours a month, 120-hour balance). HR can remove an entry
 * to undo it.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { COC_RULES, formatLongDate, manilaDate, type CocDto, type SaveCocInput } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { creditKeys, deleteCoc, getCoc, saveCoc } from './credits.api';

type Kind = NonNullable<SaveCocInput['kind']>;

const TITLES: Record<Kind, string> = {
  OVERTIME: 'Add overtime',
  EARNED: 'Add COC hours',
  DEDUCTED: 'Deduct CTO hours',
};

/** "3 h × 1.5" for COC worked out from overtime, '' otherwise. */
export function overtimeText(row: CocDto): string {
  return row.overtimeHours === null ? '' : `${row.overtimeHours} h × ${row.rate ?? 1}`;
}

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
  const start = (kind: Kind) =>
    setForm({ earnedOn: manilaDate(Date.now()), hours: kind === 'OVERTIME' ? 2 : 8, reference: '', kind });
  const kind: Kind = form?.kind ?? 'EARNED';

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">COC (for CTO)</h2>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => start('OVERTIME')}>
              Add overtime
            </Button>
            <Button variant="secondary" onClick={() => start('EARNED')}>
              Add COC hours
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
          { header: 'Overtime', cell: (row) => overtimeText(row) },
          { header: 'Left', cell: (row) => (row.kind === 'EARNED' ? row.remainingHours : '') },
          { header: 'Lapses on', cell: (row) => (row.expiresOn ? formatLongDate(row.expiresOn) : '') },
          {
            header: 'Reference',
            cell: (row) => (row.note ? `${row.reference} (${row.note})` : row.reference),
          },
          {
            header: ' ',
            cell: (row) =>
              canManage ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const what =
                      row.hours < 0 ? `the deduction of ${-row.hours} hours` : `${row.hours} hours of COC`;
                    if (window.confirm(`Remove ${what} dated ${formatLongDate(row.earnedOn)}?`)) {
                      remove.mutation.mutate(row.entryId);
                    }
                  }}
                >
                  Remove
                </Button>
              ) : null,
          },
        ]}
        rows={list.data ?? []}
        rowKey={(row) => row.entryId}
        emptyText="No COC recorded."
      />
      <Modal title={TITLES[kind]} open={form !== null} onClose={close}>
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
            {form.kind === 'OVERTIME' && (
              <p className="text-sm text-muted">
                Enter the hours of overtime rendered that day. The app works out the COC: 1 per hour on a
                working day, 1.5 on a weekend, holiday or the person&apos;s day off. Under{' '}
                {COC_RULES.minOvertimeHours} hours earns nothing; at most {COC_RULES.monthlyCapHours} hours a
                month and a {COC_RULES.balanceCapHours}-hour balance count.
              </p>
            )}
            {form.kind === 'EARNED' && (
              <p className="text-sm text-muted">
                COC hours entered as they are, for a beginning balance or a correction. For overtime, use Add
                overtime.
              </p>
            )}
            <TextField
              label={form.kind === 'OVERTIME' ? 'Hours of overtime' : 'Hours'}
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
                Save hours
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
