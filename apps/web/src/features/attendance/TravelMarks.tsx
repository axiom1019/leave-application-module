/*
 * Travel Orders and Locator Slips on My DTR: type the number and the days you were out of the office.
 * No approval in the app; the DTR shows the number on those days and counts no late, undertime or
 * absence for the part covered. A Locator Slip for part of a day is "Morning" or "Afternoon".
 */
import { useState } from 'react';
import {
  DAY_PART_LABELS,
  DAY_PARTS,
  TRAVEL_KIND_LABELS,
  TRAVEL_KINDS,
  formatInclusiveDates,
  manilaDate,
  type SaveTravelMarkInput,
  type TravelMarkDto,
} from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { addTravelMark, dtrKeys, removeTravelMark } from './attendance.api';

function blank(): SaveTravelMarkInput {
  const today = manilaDate(Date.now());
  return { kind: 'TRAVEL_ORDER', number: '', dateFrom: today, dateTo: today, part: 'WHOLE_DAY', purpose: '' };
}

const days = (m: TravelMarkDto) =>
  m.dateFrom === m.dateTo
    ? formatInclusiveDates([m.dateFrom])
    : `${formatInclusiveDates([m.dateFrom])} to ${formatInclusiveDates([m.dateTo])}`;

export function TravelMarks({
  who,
  marks,
  canEdit,
}: {
  who: string;
  marks: TravelMarkDto[];
  canEdit: boolean;
}) {
  const [form, setForm] = useState<SaveTravelMarkInput | null>(null);
  const close = () => setForm(null);
  const { mutation, fieldErrors } = useSave(
    dtrKeys.all,
    (input: SaveTravelMarkInput) => addTravelMark(who, input),
    close,
  );
  const remove = useSave(dtrKeys.all, removeTravelMark, () => undefined);
  const oneDay = form !== null && form.dateFrom === form.dateTo;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Travel Orders and Locator Slips</h2>
        {canEdit && (
          <Button variant="secondary" onClick={() => setForm(blank())}>
            Add Travel Order / Locator Slip
          </Button>
        )}
      </div>
      <ErrorNote error={remove.mutation.error} />
      <DataTable
        rows={marks}
        rowKey={(m) => m.markId}
        emptyText="None this month."
        columns={[
          { header: 'Type', cell: (m) => TRAVEL_KIND_LABELS[m.kind] },
          { header: 'No.', cell: (m) => m.number },
          { header: 'Dates', cell: (m) => days(m) },
          { header: 'Part', cell: (m) => DAY_PART_LABELS[m.part] },
          { header: 'Purpose', cell: (m) => m.purpose },
          {
            header: ' ',
            cell: (m) =>
              canEdit && (
                <button
                  type="button"
                  className="btn"
                  disabled={remove.mutation.isPending}
                  onClick={() => remove.mutation.mutate(m.markId)}
                >
                  Remove
                </button>
              ),
          },
        ]}
      />
      <Modal title="Add Travel Order / Locator Slip" open={form !== null} onClose={close}>
        {form && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(oneDay ? form : { ...form, part: 'WHOLE_DAY' });
            }}
          >
            <SelectField
              label="Type"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as SaveTravelMarkInput['kind'] })}
              options={TRAVEL_KINDS.map((k) => ({ value: k, label: TRAVEL_KIND_LABELS[k] }))}
            />
            <TextField
              label={form.kind === 'TRAVEL_ORDER' ? 'Travel Order No.' : 'Locator Slip No.'}
              required
              maxLength={60}
              value={form.number}
              onChange={(e) => setForm({ ...form, number: e.target.value })}
              error={fieldErrors.number}
            />
            <div className="flex flex-wrap gap-4">
              <TextField
                label="From"
                type="date"
                required
                value={form.dateFrom}
                onChange={(e) => {
                  const dateFrom = e.target.value;
                  setForm({ ...form, dateFrom, dateTo: form.dateTo < dateFrom ? dateFrom : form.dateTo });
                }}
                error={fieldErrors.dateFrom}
              />
              <TextField
                label="To"
                type="date"
                required
                min={form.dateFrom}
                value={form.dateTo}
                onChange={(e) => setForm({ ...form, dateTo: e.target.value })}
                error={fieldErrors.dateTo}
              />
            </div>
            {oneDay && (
              <SelectField
                label="Part of the day"
                value={form.part ?? 'WHOLE_DAY'}
                onChange={(e) => setForm({ ...form, part: e.target.value as SaveTravelMarkInput['part'] })}
                options={DAY_PARTS.map((p) => ({ value: p, label: DAY_PART_LABELS[p] }))}
                error={fieldErrors.part}
              />
            )}
            <TextField
              label="Purpose (optional)"
              maxLength={200}
              value={form.purpose ?? ''}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            />
            <ErrorNote error={mutation.error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? 'Saving…' : `Save ${TRAVEL_KIND_LABELS[form.kind]}`}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
