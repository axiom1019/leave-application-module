/*
 * "My profile", ported from the GAS app's ProfilePage: everyone sees their own record. Name, position
 * and salary (items 2, 4 and 5 of the form) can be corrected when the administrator allows it; each
 * change is logged. Email, division, employment and roles stay with HR.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ROLE_LABELS, type SaveMyProfileInput } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api';
import { adminKeys, getBootstrap, saveMyProfile } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';

type Editable = 'lastName' | 'firstName' | 'middleName' | 'position' | 'salary';

export function ProfilePage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const bootstrap = useQuery({ queryKey: adminKeys.bootstrap, queryFn: getBootstrap });
  const employee = me?.employee;
  const [form, setForm] = useState<SaveMyProfileInput | null>(null);
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: saveMyProfile,
    onSuccess: async () => {
      setSaved(true);
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ['session'] });
    },
  });
  if (employee === undefined) {
    return null;
  }
  const canEdit = bootstrap.data?.settings.profileSelfEdit ?? false;
  const initial: SaveMyProfileInput = {
    version: employee.version,
    lastName: employee.lastName,
    firstName: employee.firstName,
    middleName: employee.middleName,
    position: employee.position,
    salary: employee.salary,
  };
  const value = form ?? initial;
  const changed =
    form !== null &&
    (Object.keys(initial) as (keyof SaveMyProfileInput)[]).some((k) => form[k] !== initial[k]);
  const fieldError = (name: Editable) =>
    mutation.error instanceof ApiError
      ? mutation.error.fields.find((f) => f.path === name)?.message
      : undefined;
  const field = (name: Editable, label: string, extra: { required?: boolean; hint?: string } = {}) => (
    <TextField
      label={label}
      required={extra.required}
      hint={extra.hint}
      error={fieldError(name)}
      disabled={!canEdit}
      value={value[name] ?? ''}
      onChange={(e) => {
        setSaved(false);
        setForm({ ...value, [name]: e.target.value });
      }}
    />
  );

  return (
    <AppShell title="My profile">
      <p className="text-sm text-muted">
        These details print on your leave form (CSC Form No. 6, items 1 to 5).
      </p>
      {bootstrap.data && !canEdit && (
        <p className="rounded-md border border-line bg-amber-50 p-3 text-sm">
          Editing your own profile is switched off. Ask HR to correct anything that is wrong.
        </p>
      )}
      <form
        className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate(value);
        }}
      >
        <h2 className="text-lg font-semibold">Name</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {field('lastName', 'Last name', { required: true })}
          {field('firstName', 'First name', { required: true })}
          {field('middleName', 'Middle name')}
        </div>
        <h2 className="text-lg font-semibold">Position</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('position', 'Position', { required: true })}
          {field('salary', 'Salary', { hint: 'As it should print on the form, for example 45,000' })}
        </div>
        <ErrorNote error={mutation.error} />
        {saved && (
          <p role="status" className="text-sm text-green-800">
            Your profile is saved. Your next application uses these details.
          </p>
        )}
        {canEdit && (
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              disabled={!changed || mutation.isPending}
              onClick={() => setForm(null)}
            >
              Undo changes
            </Button>
            <Button type="submit" disabled={!changed || mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </form>

      <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4">
        <h2 className="text-lg font-semibold">Kept by HR</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted uppercase">Email</dt>
            <dd className="text-sm break-all">{employee.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted uppercase">Office/division</dt>
            <dd className="text-sm">{employee.divisionName || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted uppercase">Employment</dt>
            <dd className="text-sm">
              {employee.employmentType === 'COS' ? 'Contract of service (COS)' : 'Regular'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted uppercase">Roles</dt>
            <dd className="text-sm">
              {employee.roles.length ? employee.roles.map((r) => ROLE_LABELS[r]).join(', ') : 'Employee'}
            </dd>
          </div>
        </dl>
        <p className="text-sm text-muted">Ask HR to change these.</p>
      </section>
    </AppShell>
  );
}
