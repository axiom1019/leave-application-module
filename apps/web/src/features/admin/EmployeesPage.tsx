/*
 * Staff (HR): register people and keep their records (items 1–5 of the form, roles, active or not).
 * Only the system administrator may give or remove the HR role; nobody is made administrator here.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  EMPLOYMENT_TYPES,
  ROLE_HINTS,
  ROLE_LABELS,
  ROLES,
  WORK_SCHEDULES,
  WORK_SCHEDULE_INFO,
  type EmployeeDto,
  type Role,
  type SaveEmployeeInput,
} from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { AddButton } from '../../components/ui/AddButton';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SearchInput } from '../../components/ui/SearchInput';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../auth/useAuth';
import { adminKeys, getDivisions, getEmployees, removeEmployee, saveEmployee } from './admin.api';
import { useSave } from './useSave';
import { DivisionTag } from '../../components/ui/DivisionTag';

/** Roles the administrator can tick here (ADMIN is never given in the app). One person can have several. */
const ROLE_CHOICES: Role[] = ROLES.filter((role) => role !== 'ADMIN');

interface Editing {
  employeeId?: string;
  input: SaveEmployeeInput;
  /** The saved record, for Remove / Restore. */
  person?: EmployeeDto;
}

const NEW_PERSON: SaveEmployeeInput = {
  email: '',
  lastName: '',
  firstName: '',
  middleName: '',
  divisionId: '',
  position: '',
  salary: '',
  employmentType: 'REGULAR',
  soloParent: false,
  workSchedule: 'STANDARD',
  roles: [],
  isActive: true,
};

const toInput = (p: EmployeeDto): SaveEmployeeInput => ({
  version: p.version,
  email: p.email,
  lastName: p.lastName,
  firstName: p.firstName,
  middleName: p.middleName,
  divisionId: p.divisionId,
  position: p.position,
  salary: p.salary,
  employmentType: p.employmentType,
  soloParent: p.soloParent,
  workSchedule: p.workSchedule,
  roles: p.roles,
  isActive: p.isActive,
});

export function EmployeesPage() {
  const people = useQuery({ queryKey: adminKeys.employees, queryFn: getEmployees });
  const divisions = useQuery({ queryKey: adminKeys.divisions, queryFn: getDivisions });
  const [search, setSearch] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const myId = useAuth().me?.employee.employeeId;
  const close = () => {
    setEditing(null);
    setConfirmRemove(false);
  };
  const removal = useSave(
    adminKeys.employees,
    (p: EmployeeDto) => removeEmployee(p.employeeId, p.removed),
    close,
  ).mutation;
  const { mutation, fieldErrors } = useSave(
    adminKeys.employees,
    (e: Editing) => saveEmployee(e.employeeId, e.input),
    close,
  );
  const set = (change: Partial<SaveEmployeeInput>) =>
    editing && setEditing({ ...editing, input: { ...editing.input, ...change } });

  const query = search.trim().toLowerCase();
  const removedCount = (people.data ?? []).filter((p) => p.removed).length;
  const rows = (people.data ?? [])
    .filter((p) => showRemoved || !p.removed)
    .filter(
      (p) =>
        query === '' ||
        `${p.fullName} ${p.email} ${p.divisionName} ${p.divisionCode}`.toLowerCase().includes(query),
    );
  function toggleRole(role: Role) {
    if (!editing) {
      return;
    }
    const roles = editing.input.roles;
    set({ roles: roles.includes(role) ? roles.filter((r) => r !== role) : [...roles, role] });
  }

  return (
    <AppShell
      title="People"
      description="Only addresses registered here can sign in. Use the person's govmail, or the personal email they give for staff without govmail and COS staff."
      actions={<AddButton label="Register a person" onClick={() => setEditing({ input: NEW_PERSON })} />}
    >
      <div className="flex items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Name, email or division" />
        {removedCount > 0 && (
          <label className="flex items-center gap-2 text-sm whitespace-nowrap">
            <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} />
            Show removed ({removedCount})
          </label>
        )}
      </div>
      <ErrorNote error={people.error} />
      <DataTable
        columns={[
          { header: 'Name', cell: (p) => p.fullName },
          { header: 'Email', cell: (p) => p.email },
          { header: 'Division', cell: (p) => <DivisionTag code={p.divisionCode} name={p.divisionName} /> },
          { header: 'Roles', cell: (p) => p.roles.map((r) => ROLE_LABELS[r]).join(', ') || 'Staff' },
          { header: 'Active', cell: (p) => (p.removed ? 'Removed' : p.isActive ? 'Yes' : 'No') },
        ]}
        rows={rows}
        rowKey={(p) => p.employeeId}
        onRowClick={(p) => setEditing({ employeeId: p.employeeId, input: toInput(p), person: p })}
      />
      <Modal
        title={
          editing?.person?.removed
            ? 'Removed account'
            : editing?.employeeId
              ? 'Edit person'
              : 'Register a person'
        }
        open={editing !== null}
        onClose={close}
      >
        {editing?.person?.removed && (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              <b>{editing.person.fullName}</b> ({editing.person.email}) was removed. Their applications,
              credits, DTR and history are kept. Restoring brings the account back as active: they can sign in
              again and show up in lists.
            </p>
            <ErrorNote error={removal.error} />
            <div className="flex justify-end">
              <Button
                disabled={removal.isPending}
                onClick={() => editing.person && removal.mutate(editing.person)}
              >
                Restore account
              </Button>
            </div>
          </div>
        )}
        {editing && !editing.person?.removed && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(editing);
            }}
          >
            <TextField
              label="Email"
              type="email"
              required
              value={editing.input.email}
              onChange={(e) => set({ email: e.target.value })}
              error={fieldErrors.email}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField
                label="Last name"
                required
                value={editing.input.lastName}
                onChange={(e) => set({ lastName: e.target.value })}
                error={fieldErrors.lastName}
              />
              <TextField
                label="First name"
                required
                value={editing.input.firstName}
                onChange={(e) => set({ firstName: e.target.value })}
                error={fieldErrors.firstName}
              />
              <TextField
                label="Middle name"
                value={editing.input.middleName ?? ''}
                onChange={(e) => set({ middleName: e.target.value })}
              />
            </div>
            <SelectField
              label="Division"
              placeholder="Choose"
              required
              options={(divisions.data ?? []).map((d) => ({ value: d.divisionId, label: d.name }))}
              value={editing.input.divisionId}
              onChange={(e) => set({ divisionId: e.target.value })}
              error={fieldErrors.divisionId}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Position"
                hint="May be left blank: staff can fill it in under My profile."
                value={editing.input.position}
                onChange={(e) => set({ position: e.target.value })}
                error={fieldErrors.position}
              />
              <TextField
                label="Salary"
                value={editing.input.salary ?? ''}
                onChange={(e) => set({ salary: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField
                label="Employment"
                options={EMPLOYMENT_TYPES.map((t) => ({
                  value: t,
                  label: t === 'COS' ? 'Contract of service' : 'Regular',
                }))}
                value={editing.input.employmentType}
                onChange={(e) =>
                  set({ employmentType: e.target.value as SaveEmployeeInput['employmentType'] })
                }
              />
              <SelectField
                label="Usual work schedule"
                options={WORK_SCHEDULES.map((s) => ({ value: s, label: WORK_SCHEDULE_INFO[s].label }))}
                value={editing.input.workSchedule ?? 'STANDARD'}
                onChange={(e) => set({ workSchedule: e.target.value as SaveEmployeeInput['workSchedule'] })}
              />
            </div>
            <fieldset className="grid gap-2 text-sm sm:grid-cols-2">
              <legend className="mb-1 font-medium">Roles</legend>
              <p className="muted small sm:col-span-2">
                Everyone can file their own leave and see their own DTR. Tick every job this person does.
              </p>
              {ROLE_CHOICES.map((role) => (
                <label key={role} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={editing.input.roles.includes(role)}
                    onChange={() => toggleRole(role)}
                  />
                  <span>
                    {ROLE_LABELS[role]}
                    {ROLE_HINTS[role] && <span className="muted small block">{ROLE_HINTS[role]}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(editing.input.soloParent)}
                onChange={(e) => set({ soloParent: e.target.checked })}
              />
              Solo parent (7 days of solo parent leave a year)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editing.input.isActive}
                onChange={(e) => set({ isActive: e.target.checked })}
              />
              Active (can sign in)
            </label>
            <ErrorNote error={mutation.error} />
            <ErrorNote error={removal.error} />
            {confirmRemove && editing.person && (
              <p className="text-sm" role="alert">
                Remove <b>{editing.person.fullName}</b>? Use this for a duplicate or someone who has left.
                They can no longer sign in and disappear from People and every list. Nothing is deleted, and
                you can restore the account with &quot;Show removed&quot;.
              </p>
            )}
            <div className="flex justify-between gap-2">
              {editing.person &&
              editing.person.employeeId !== myId &&
              !editing.person.roles.includes('ADMIN') ? (
                confirmRemove ? (
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setConfirmRemove(false)}>
                      Keep
                    </Button>
                    <Button
                      variant="danger"
                      disabled={removal.isPending}
                      onClick={() => editing.person && removal.mutate(editing.person)}
                    >
                      Yes, remove
                    </Button>
                  </div>
                ) : (
                  <Button variant="secondary" onClick={() => setConfirmRemove(true)}>
                    Remove account
                  </Button>
                )
              ) : (
                <span />
              )}
              <Button type="submit" disabled={mutation.isPending}>
                Save person
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
