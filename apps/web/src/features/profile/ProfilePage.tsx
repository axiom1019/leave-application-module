/*
 * "My profile": staff correct their own name, position and salary (items 2, 4 and 5 of the form),
 * when the administrator allows it. Each change is logged. Everything else stays with HR.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { SaveMyProfileInput } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { TextField } from '../../components/ui/TextField';
import { saveMyProfile } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';

export function ProfilePage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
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
  const value: SaveMyProfileInput = form ?? {
    version: employee.version,
    lastName: employee.lastName,
    firstName: employee.firstName,
    middleName: employee.middleName,
    position: employee.position,
    salary: employee.salary,
  };
  const set = (change: Partial<SaveMyProfileInput>) => {
    setSaved(false);
    setForm({ ...value, ...change });
  };

  return (
    <AppShell title="My profile">
      <p className="text-sm text-muted">
        {employee.email} · {employee.divisionName}. To change your email, division or roles, ask HR.
      </p>
      <form
        className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate(value);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label="Last name"
            required
            value={value.lastName}
            onChange={(e) => set({ lastName: e.target.value })}
          />
          <TextField
            label="First name"
            required
            value={value.firstName}
            onChange={(e) => set({ firstName: e.target.value })}
          />
          <TextField
            label="Middle name"
            value={value.middleName ?? ''}
            onChange={(e) => set({ middleName: e.target.value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Position"
            required
            value={value.position}
            onChange={(e) => set({ position: e.target.value })}
          />
          <TextField
            label="Salary"
            value={value.salary ?? ''}
            onChange={(e) => set({ salary: e.target.value })}
          />
        </div>
        <ErrorNote error={mutation.error} />
        {saved && (
          <p role="status" className="text-sm text-green-800">
            Saved. Your next application uses these details.
          </p>
        )}
        <div>
          <Button type="submit" disabled={mutation.isPending}>
            Save
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
