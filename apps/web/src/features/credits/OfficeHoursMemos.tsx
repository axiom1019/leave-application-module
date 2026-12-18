/*
 * Office hours memos (HR, on the Work schedules page): when Central Office issues a memo, for example
 * on a holiday week, everyone works 8:00 AM to 5:00 PM, Monday to Friday, on its dates, whatever their
 * own schedule. Late, undertime and leave days follow those hours. Without a memo, skeletal and
 * compressed stay (Ace, 2026-12-17).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { addDays, dateRange, formatInclusiveDates } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { creditKeys, getOfficeHours, removeOfficeHours, saveOfficeHours } from './credits.api';

export function OfficeHoursMemos({ week, canEdit }: { week: string; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const memos = useQuery({ queryKey: creditKeys.officeHours, queryFn: getOfficeHours });
  const [dateFrom, setFrom] = useState('');
  const [dateTo, setTo] = useState('');
  const [memo, setMemo] = useState('');
  const [adding, setAdding] = useState(false);
  const close = () => {
    setAdding(false);
    setFrom('');
    setTo('');
    setMemo('');
    add.reset();
  };
  const done = async (next: Awaited<ReturnType<typeof getOfficeHours>>) => {
    queryClient.setQueryData(creditKeys.officeHours, next);
    await queryClient.invalidateQueries({ queryKey: ['dtr'] });
    await queryClient.invalidateQueries({ queryKey: creditKeys.all });
  };
  const add = useMutation({
    mutationFn: () => saveOfficeHours({ dateFrom, dateTo: dateTo || dateFrom, memo }),
    onSuccess: async (next) => {
      await done(next);
      close();
    },
  });
  const remove = useMutation({ mutationFn: removeOfficeHours, onSuccess: done });
  const friday = addDays(week, 4);

  return (
    <section className="card card-pad flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Office hours memos</h2>
          <p className="muted small">
            When Central Office issues a memo (for example on a holiday week), add its dates here: everyone
            works 8:00 AM to 5:00 PM, Monday to Friday, on those dates. Without a memo, skeletal and
            compressed stay as set below.
          </p>
        </div>
        {canEdit && <Button onClick={() => setAdding(true)}>Change Holiday Schedule</Button>}
      </div>
      <Modal
        title="Add office hours memo"
        description="Everyone works 8:00 AM to 5:00 PM, Monday to Friday, on these dates."
        open={adding}
        onClose={close}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate();
          }}
        >
          <TextField
            label="First day"
            type="date"
            required
            value={dateFrom}
            onChange={(e) => setFrom(e.target.value)}
          />
          <TextField
            label="Last day"
            type="date"
            hint="Leave blank for a one-day memo. At most 31 days."
            min={dateFrom}
            value={dateTo}
            onChange={(e) => setTo(e.target.value)}
          />
          <TextField
            label="Memo number or subject"
            required
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
          <p className="muted small">
            Late, undertime and leave days follow 8:00 to 5:00 on these dates. Fridays are working days even
            for compressed staff. Noon punches work as usual.
          </p>
          <ErrorNote error={add.error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={add.isPending}>
              Save memo
            </Button>
          </div>
        </form>
      </Modal>
      <ErrorNote error={memos.error ?? remove.error} />
      {(memos.data ?? []).length > 0 && (
        <ul className="flex flex-col gap-2">
          {(memos.data ?? []).map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
            >
              <span>
                <b>{formatInclusiveDates(dateRange(row.dateFrom, row.dateTo))}</b> · {row.memo}{' '}
                {row.dateFrom <= friday && row.dateTo >= week && <span className="tag warn">This week</span>}
              </span>
              {canEdit && (
                <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(row.id)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {memos.data?.length === 0 && <p className="muted small">No memos yet.</p>}
    </section>
  );
}
