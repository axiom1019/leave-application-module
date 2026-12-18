/*
 * Weekly work schedules (HR and administrator): pick a week, set each person to a standard or a
 * compressed week. A change holds from that Monday until the next change; leave dates are counted by
 * the schedule of their own week.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { isScheduleOfficer, manilaDate, mondayOf, type PersonSchedule } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { SearchInput } from '../../components/ui/SearchInput';
import { TextField } from '../../components/ui/TextField';
import { creditKeys, getWeek, saveWeek } from './credits.api';
import { useRoles } from '../auth/useAuth';
import { OfficeHoursMemos } from './OfficeHoursMemos';
import { DivisionTag } from '../../components/ui/DivisionTag';

const LABELS: Record<PersonSchedule, string> = {
  STANDARD: 'Standard (8 hours, Mon–Fri)',
  COMPRESSED: 'Compressed (10 hours, Mon–Thu)',
};

export function SchedulesPage() {
  const queryClient = useQueryClient();
  const [week, setWeek] = useState(() => mondayOf(manilaDate(Date.now())));
  const [search, setSearch] = useState('');
  const [changes, setChanges] = useState<Record<string, PersonSchedule>>({});
  const rows = useQuery({ queryKey: creditKeys.week(week), queryFn: () => getWeek(week) });
  // The schedule officer changes schedules; the viewer only looks (Ace, 2026-12-18).
  const canEdit = isScheduleOfficer(useRoles());
  const save = useMutation({
    mutationFn: () =>
      saveWeek({
        week,
        changes: Object.entries(changes).map(([employeeId, schedule]) => ({ employeeId, schedule })),
      }),
    onSuccess: async (next) => {
      queryClient.setQueryData(creditKeys.week(week), next);
      await queryClient.invalidateQueries({ queryKey: ['schedules'] });
      await queryClient.invalidateQueries({ queryKey: creditKeys.all });
      setChanges({});
    },
  });
  const wanted = search.trim().toLowerCase();
  const shown = (rows.data ?? []).filter((row) =>
    `${row.employeeName} ${row.divisionName} ${row.divisionCode}`.toLowerCase().includes(wanted),
  );
  const changed = Object.keys(changes).length;

  return (
    <AppShell
      title="Work schedules"
      description="Who works skeletal or compressed, week by week. A change starts on the Monday of the week shown and stays until you change it again. Leave days are counted by the schedule of their week: a compressed-week day takes 1.25 of VL/SL, and its Friday is a day off."
    >
      <OfficeHoursMemos week={week} canEdit={canEdit} />
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="Week of (Monday)"
          type="date"
          value={week}
          onChange={(e) => {
            if (e.target.value !== '') {
              setWeek(mondayOf(e.target.value));
              setChanges({});
            }
          }}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Name or division" />
      </div>
      <ErrorNote error={rows.error ?? save.error} />
      <DataTable
        columns={[
          {
            header: 'Employee',
            cell: (row) => (
              <div>
                <p className="font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted">
                  <DivisionTag code={row.divisionCode} name={row.divisionName} />
                </p>
              </div>
            ),
          },
          { header: 'Usual', cell: (row) => (row.usual === 'COMPRESSED' ? 'Compressed' : 'Standard') },
          {
            header: 'This week',
            cell: (row) =>
              !canEdit ? (
                LABELS[row.schedule]
              ) : (
                <select
                  aria-label={`Schedule of ${row.employeeName}`}
                  className="input"
                  value={changes[row.employeeId] ?? row.schedule}
                  onChange={(e) => {
                    const value = e.target.value as PersonSchedule;
                    const next = { ...changes };
                    if (value === row.schedule) {
                      delete next[row.employeeId];
                    } else {
                      next[row.employeeId] = value;
                    }
                    setChanges(next);
                  }}
                >
                  {(Object.keys(LABELS) as PersonSchedule[]).map((value) => (
                    <option key={value} value={value}>
                      {LABELS[value]}
                    </option>
                  ))}
                </select>
              ),
          },
          { header: 'Set', cell: (row) => (row.setThisWeek ? 'This week' : 'Carried over') },
        ]}
        rows={shown}
        rowKey={(row) => row.employeeId}
        emptyText={rows.isPending ? 'Loading…' : 'No one matches.'}
      />
      {canEdit && (
        <div className="flex justify-end">
          <Button disabled={changed === 0 || save.isPending} onClick={() => save.mutate()}>
            {changed === 0 ? 'No changes' : `Save ${changed} change${changed === 1 ? '' : 's'}`}
          </Button>
        </div>
      )}
    </AppShell>
  );
}
