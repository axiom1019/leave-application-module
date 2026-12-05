/*
 * OIC Regional Director (the Regional Director and the administrator name them; HR can look). On the
 * dates set, the OIC signs 7.C as "OIC, Regional Director". Dates may not overlap another OIC's.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatLongDate, type SaveOicInput } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { AddButton } from '../../components/ui/AddButton';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../auth/useAuth';
import { adminKeys, deleteOic, getEmployees, getOic, saveOic } from './admin.api';
import { useSave } from './useSave';

const EMPTY: SaveOicInput = { employeeId: '', startDate: '', endDate: '', remarks: '' };

export function OicPage() {
  const { me } = useAuth();
  const canEdit = Boolean(
    me?.employee.roles.some((role) => role === 'REGIONAL_DIRECTOR' || role === 'ADMIN'),
  );
  const list = useQuery({ queryKey: adminKeys.oic, queryFn: getOic });
  const people = useQuery({ queryKey: adminKeys.employees, queryFn: getEmployees, enabled: canEdit });
  const [form, setForm] = useState<SaveOicInput | null>(null);
  const close = () => setForm(null);
  const { mutation, fieldErrors } = useSave(adminKeys.oic, saveOic, close);
  const remove = useSave(adminKeys.oic, deleteOic, () => undefined);

  return (
    <AppShell title="OIC Regional Director">
      {canEdit && (
        <div className="flex justify-end">
          <AddButton label="Name an OIC" onClick={() => setForm(EMPTY)} />
        </div>
      )}
      <ErrorNote error={list.error ?? remove.mutation.error} />
      <DataTable
        columns={[
          { header: 'OIC', cell: (row) => row.employeeName },
          { header: 'From', cell: (row) => formatLongDate(row.startDate) },
          { header: 'To', cell: (row) => formatLongDate(row.endDate) },
          { header: 'Remarks', cell: (row) => row.remarks },
          {
            header: '',
            cell: (row) =>
              canEdit ? (
                <Button variant="secondary" onClick={() => remove.mutation.mutate(row.assignmentId)}>
                  Remove
                </Button>
              ) : null,
          },
        ]}
        rows={list.data ?? []}
        rowKey={(row) => row.assignmentId}
        emptyText="No OIC named."
      />
      <Modal title="Name an OIC" open={form !== null} onClose={close}>
        {form && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(form);
            }}
          >
            <SelectField
              label="Employee"
              placeholder="Choose"
              required
              options={(people.data ?? []).map((p) => ({ value: p.employeeId, label: p.fullName }))}
              value={form.employeeId}
              onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              error={fieldErrors.employeeId}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="From"
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                error={fieldErrors.startDate}
              />
              <TextField
                label="To"
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                error={fieldErrors.endDate}
              />
            </div>
            <TextField
              label="Remarks (optional)"
              value={form.remarks ?? ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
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
    </AppShell>
  );
}
