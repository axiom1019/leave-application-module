/*
 * Personal details of a 201 file, in the order of the CSC Personal Data Sheet. Everything may stay
 * blank and be filled in later.
 */
import { useState } from 'react';
import {
  BLOOD_TYPES,
  CIVIL_STATUS_LABELS,
  CIVIL_STATUSES,
  SEX_LABELS,
  SEXES,
  type PersonalDto,
} from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { recordKeys, savePersonal } from './records.api';

type TextKey = Exclude<keyof PersonalDto, 'version' | 'sex' | 'civilStatus' | 'bloodType'>;

export function PersonalForm({ who, saved, canEdit }: { who: string; saved: PersonalDto; canEdit: boolean }) {
  const [draft, setDraft] = useState<PersonalDto | null>(null);
  const [done, setDone] = useState(false);
  const value = draft ?? saved;
  const { mutation, fieldErrors } = useSave(
    recordKeys.all,
    (input: PersonalDto) => savePersonal(who, input),
    () => {
      setDraft(null);
      setDone(true);
    },
  );
  const set = (change: Partial<PersonalDto>) => {
    setDone(false);
    setDraft({ ...value, ...change });
  };
  const field = (key: TextKey, label: string, maxLength: number, type = 'text') => (
    <TextField
      label={label}
      type={type}
      maxLength={type === 'date' ? undefined : maxLength}
      disabled={!canEdit}
      value={value[key]}
      onChange={(e) => set({ [key]: e.target.value })}
      error={fieldErrors[key]}
    />
  );
  const choice = (
    key: 'sex' | 'civilStatus' | 'bloodType',
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <SelectField
      label={label}
      placeholder="Choose…"
      disabled={!canEdit}
      value={value[key]}
      onChange={(e) => set({ [key]: e.target.value } as Partial<PersonalDto>)}
      options={options}
      error={fieldErrors[key]}
    />
  );
  const three = 'grid gap-3 sm:grid-cols-3';

  return (
    <form
      className="card card-pad flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate(value);
      }}
    >
      <h2 className="text-lg font-semibold">About</h2>
      <div className={three}>
        {field('birthDate', 'Date of birth', 10, 'date')}
        {field('birthPlace', 'Place of birth', 120)}
        {field('citizenship', 'Citizenship', 60)}
        {choice(
          'sex',
          'Sex at birth',
          SEXES.map((s) => ({ value: s, label: SEX_LABELS[s] })),
        )}
        {choice(
          'civilStatus',
          'Civil status',
          CIVIL_STATUSES.map((s) => ({ value: s, label: CIVIL_STATUS_LABELS[s] })),
        )}
        {choice(
          'bloodType',
          'Blood type',
          BLOOD_TYPES.map((b) => ({ value: b, label: b })),
        )}
      </div>
      <h2 className="text-lg font-semibold">Address and contact</h2>
      {field('residentialAddress', 'Residential address', 300)}
      {field('permanentAddress', 'Permanent address', 300)}
      <div className="grid gap-3 sm:grid-cols-2">
        {field('mobile', 'Mobile no.', 30)}
        {field('telephone', 'Telephone no.', 30)}
      </div>
      <h2 className="text-lg font-semibold">ID numbers</h2>
      <div className={three}>
        {field('employeeNo', 'Agency employee no.', 30)}
        {field('umid', 'UMID ID no.', 30)}
        {field('pagibig', 'Pag-IBIG ID no.', 30)}
        {field('philhealth', 'PhilHealth no.', 30)}
        {field('philsys', 'PhilSys no. (PSN)', 30)}
        {field('tin', 'TIN', 30)}
      </div>
      <h2 className="text-lg font-semibold">In an emergency, contact</h2>
      <div className={three}>
        {field('emergencyName', 'Name', 120)}
        {field('emergencyRelation', 'Relationship', 60)}
        {field('emergencyPhone', 'Phone no.', 30)}
      </div>
      <ErrorNote error={mutation.error} />
      {done && (
        <p role="status" className="ok-text">
          Personal details saved.
        </p>
      )}
      {canEdit ? (
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            variant="secondary"
            disabled={draft === null || mutation.isPending}
            onClick={() => {
              mutation.reset();
              setDraft(null);
            }}
          >
            Undo changes
          </Button>
          <Button type="submit" disabled={draft === null || mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save personal details'}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted">Ask HR to change these.</p>
      )}
    </form>
  );
}
