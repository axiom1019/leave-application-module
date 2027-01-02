/*
 * Civil service eligibilities and professional licences. A licence past its "valid until" date is
 * marked expired.
 */
import { useState } from 'react';
import { formatLongDate, manilaDate, type EligibilityDto, type SaveEligibilityInput } from '@leave/shared';
import { AddButton } from '../../components/ui/AddButton';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { recordKeys, removeEligibility, saveEligibility } from './records.api';
import { FormButtons, RowButtons } from './RowButtons';

const BLANK: SaveEligibilityInput = {
  title: '',
  rating: '',
  examDate: '',
  examPlace: '',
  licenseNumber: '',
  validUntil: '',
};

export function EligibilityPanel({
  who,
  items,
  canManage,
}: {
  who: string;
  items: EligibilityDto[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<{ id: string | null; form: SaveEligibilityInput } | null>(null);
  const save = useSave(
    recordKeys.all,
    (input: { id: string | null; form: SaveEligibilityInput }) => saveEligibility(who, input.id, input.form),
    () => setEditing(null),
  );
  const close = () => {
    setEditing(null);
    save.mutation.reset();
  };
  const remove = useSave(
    recordKeys.all,
    (eligibilityId: string) => removeEligibility(who, eligibilityId),
    () => undefined,
  );
  const [today] = useState(() => manilaDate(Date.now()));
  const field = (key: keyof SaveEligibilityInput, label: string, maxLength: number, type = 'text') =>
    editing && (
      <TextField
        label={label}
        type={type}
        required={key === 'title'}
        maxLength={type === 'date' ? undefined : maxLength}
        value={editing.form[key]}
        onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [key]: e.target.value } })}
        error={save.fieldErrors[key]}
      />
    );

  return (
    <section className="flex flex-col gap-3">
      {canManage && (
        <div className="flex justify-end">
          <AddButton label="Add eligibility" onClick={() => setEditing({ id: null, form: BLANK })} />
        </div>
      )}
      <ErrorNote error={remove.mutation.error} />
      <DataTable
        rows={items}
        rowKey={(e) => e.eligibilityId}
        emptyText="No eligibility entered yet."
        emptyAction={
          canManage && (
            <AddButton label="Add eligibility" onClick={() => setEditing({ id: null, form: BLANK })} />
          )
        }
        columns={[
          { header: 'Eligibility', cell: (e) => e.title },
          { header: 'Rating', cell: (e) => e.rating },
          {
            header: 'Exam or conferment',
            cell: (e) => (e.examDate === '' ? '' : formatLongDate(e.examDate)),
          },
          { header: 'Place', cell: (e) => e.examPlace },
          { header: 'Licence no.', cell: (e) => e.licenseNumber },
          {
            header: 'Valid until',
            cell: (e) =>
              e.validUntil === '' ? (
                ''
              ) : (
                <span>
                  {formatLongDate(e.validUntil)}{' '}
                  {e.validUntil < today && <span className="tag danger">Expired</span>}
                </span>
              ),
          },
          ...(canManage
            ? [
                {
                  header: ' ',
                  cell: (e: EligibilityDto) => (
                    <RowButtons
                      what={e.title}
                      busy={remove.mutation.isPending}
                      onEdit={() => {
                        const { eligibilityId, ...rest } = e;
                        setEditing({ id: eligibilityId, form: rest });
                      }}
                      onRemove={() => remove.mutation.mutate(e.eligibilityId)}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      <Modal
        title={editing?.id ? 'Correct eligibility' : 'Add eligibility'}
        open={editing !== null}
        onClose={close}
      >
        {editing && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutation.mutate(editing);
            }}
          >
            {field('title', 'Eligibility or licence', 160)}
            <div className="grid gap-4 sm:grid-cols-2">
              {field('rating', 'Rating (if any)', 20)}
              {field('examDate', 'Date of exam or conferment', 10, 'date')}
            </div>
            {field('examPlace', 'Place of exam or conferment', 120)}
            <div className="grid gap-4 sm:grid-cols-2">
              {field('licenseNumber', 'Licence no. (if any)', 40)}
              {field('validUntil', 'Valid until', 10, 'date')}
            </div>
            <ErrorNote error={save.mutation.error} />
            <FormButtons saveLabel="Save eligibility" onCancel={close} saving={save.mutation.isPending} />
          </form>
        )}
      </Modal>
    </section>
  );
}
