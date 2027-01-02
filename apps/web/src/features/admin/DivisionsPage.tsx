/*
 * Divisions (HR): name, code, who chairs it (signs as Division Chief for its staff), and "no chief"
 * for offices like Legal whose staff go straight to the next signatory.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { DivisionDto, SaveDivisionInput } from '@leave/shared';
import { useRoles } from '../auth/useAuth';
import { AddButton } from '../../components/ui/AddButton';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { adminKeys, getDivisions, getEmployees, saveDivision } from './admin.api';
import { useSave } from './useSave';
import { SetupShell } from './SetupShell';

interface Editing {
  divisionId?: string;
  input: SaveDivisionInput;
}

const toInput = (d: DivisionDto): SaveDivisionInput => ({
  name: d.name,
  code: d.code,
  chiefEmployeeId: d.chiefEmployeeId,
  noChief: d.noChief,
  isActive: d.isActive,
});

export function DivisionsPage() {
  const canEdit = useRoles().has('ADMIN');
  const divisions = useQuery({ queryKey: adminKeys.divisions, queryFn: getDivisions });
  const people = useQuery({ queryKey: adminKeys.employees, queryFn: getEmployees });
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);
  const { mutation, fieldErrors } = useSave(
    adminKeys.divisions,
    (e: Editing) => saveDivision(e.divisionId, e.input),
    close,
  );
  const set = (change: Partial<SaveDivisionInput>) =>
    editing && setEditing({ ...editing, input: { ...editing.input, ...change } });

  return (
    <SetupShell
      actions={
        canEdit ? (
          <AddButton
            label="Add division"
            onClick={() => setEditing({ input: { name: '', code: '', isActive: true } })}
          />
        ) : undefined
      }
    >
      <ErrorNote error={divisions.error} />
      <DataTable
        columns={[
          { header: 'Code', cell: (row) => row.code },
          { header: 'Division', cell: (row) => row.name },
          { header: 'Chief', cell: (row) => (row.noChief ? 'No chief' : row.chiefName || '—') },
          { header: 'Active', cell: (row) => (row.isActive ? 'Yes' : 'No') },
        ]}
        rows={divisions.data ?? []}
        rowKey={(row) => row.divisionId}
        onRowClick={
          canEdit ? (row) => setEditing({ divisionId: row.divisionId, input: toInput(row) }) : undefined
        }
      />
      <Modal
        title={editing?.divisionId ? 'Edit division' : 'Add division'}
        open={editing !== null}
        onClose={close}
      >
        {editing && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(editing);
            }}
          >
            <TextField
              label="Name"
              required
              value={editing.input.name}
              onChange={(e) => set({ name: e.target.value })}
              error={fieldErrors.name}
            />
            <TextField
              label="Code"
              required
              value={editing.input.code}
              onChange={(e) => set({ code: e.target.value })}
              error={fieldErrors.code}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(editing.input.noChief)}
                onChange={(e) => set({ noChief: e.target.checked })}
              />
              No Division Chief (staff go straight to the next signatory)
            </label>
            {!editing.input.noChief && (
              <SelectField
                label="Division Chief"
                placeholder="Nobody yet"
                options={(people.data ?? [])
                  .filter((p) => p.isActive)
                  .map((p) => ({ value: p.employeeId, label: p.fullName }))}
                value={editing.input.chiefEmployeeId ?? ''}
                onChange={(e) => set({ chiefEmployeeId: e.target.value })}
                error={fieldErrors.chiefEmployeeId}
              />
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editing.input.isActive}
                onChange={(e) => set({ isActive: e.target.checked })}
              />
              Active
            </label>
            <ErrorNote error={mutation.error} />
            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending}>
                Save division
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </SetupShell>
  );
}
