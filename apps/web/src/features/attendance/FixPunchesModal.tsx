/*
 * HR corrects one day's punches (a missed punch, a device problem), with the reason. The day then keeps
 * HR's times even if the device file is uploaded again. Blank a box for "no punch".
 */
import { useState } from 'react';
import type { CorrectDayInput, DtrDayDto } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { correctDay, dtrKeys } from './attendance.api';

export function FixPunchesModal({
  employeeId,
  day,
  onClose,
}: {
  employeeId: string;
  day: DtrDayDto | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState<CorrectDayInput | null>(null);
  const shown: CorrectDayInput | null =
    form ?? (day && { amIn: day.amIn, amOut: day.amOut, pmIn: day.pmIn, pmOut: day.pmOut, reason: '' });
  const close = () => {
    setForm(null);
    onClose();
  };
  const { mutation, fieldErrors } = useSave(
    dtrKeys.all,
    (input: CorrectDayInput) => correctDay(employeeId, day?.date ?? '', input),
    close,
  );
  const set = (change: Partial<CorrectDayInput>) => shown && setForm({ ...shown, ...change });

  return (
    <Modal title={`Correct punches, ${day?.date ?? ''}`} open={day !== null} onClose={close}>
      {shown && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate(shown);
          }}
        >
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="AM in"
              type="time"
              value={shown.amIn}
              onChange={(e) => set({ amIn: e.target.value })}
            />
            <TextField
              label="AM out"
              type="time"
              value={shown.amOut}
              onChange={(e) => set({ amOut: e.target.value })}
            />
            <TextField
              label="PM in"
              type="time"
              value={shown.pmIn}
              onChange={(e) => set({ pmIn: e.target.value })}
            />
            <TextField
              label="PM out"
              type="time"
              value={shown.pmOut}
              onChange={(e) => set({ pmOut: e.target.value })}
            />
          </div>
          <TextField
            label="Reason"
            required
            maxLength={200}
            hint="For example: forgot to punch out, per logbook"
            value={shown.reason}
            onChange={(e) => set({ reason: e.target.value })}
            error={fieldErrors.reason}
          />
          <p className="text-sm text-muted">Uploading the device file again will not change this day.</p>
          <ErrorNote error={mutation.error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save correction'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
