/*
 * "Attendance summary" (HR and the administrator): everyone's month from the DTR, with who is late,
 * absent or missing a punch, and a button that sends the month's late and undertime to leave credits
 * (deducted from VL; COS staff have no VL). Sending again replaces what was sent, so fix punches first.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { hoursMinutes, isDtrOfficer, manilaDate } from '@leave/shared';
import { useRoles } from '../auth/useAuth';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Loading } from '../../components/ui/Loading';
import { TextField } from '../../components/ui/TextField';
import { attendanceKeys, getSummary, sendTardiness } from './attendance.api';
import { DivisionTag } from '../../components/ui/DivisionTag';

export function AttendanceSummaryPage() {
  const canSend = isDtrOfficer(useRoles());
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(() => manilaDate(Date.now()).slice(0, 7));
  const valid = /^\d{4}-\d{2}$/.test(month);
  const summary = useQuery({
    queryKey: attendanceKeys.summary(month),
    queryFn: () => getSummary(month),
    enabled: valid,
  });
  const send = useMutation({
    mutationFn: () => sendTardiness(month),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['dtr'] });
      await queryClient.invalidateQueries({ queryKey: ['credits'] });
    },
  });
  const rows = summary.data ?? [];
  const toSend = rows.filter(
    (r) => r.employmentType === 'REGULAR' && r.linked && r.lateMinutes + r.undertimeMinutes > 0,
  );
  const problems = rows.filter((r) => r.missingPunchDays > 0).length;

  return (
    <AppShell
      title="Attendance summary"
      description="Everyone's month from the biometric uploads. Open a person to fix a missed punch. When the month is checked, send the late and undertime to leave credits (it comes off VL)."
    >
      <section className="card card-pad flex flex-wrap items-end gap-4">
        <TextField label="Month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        {canSend && (
          <Button
            disabled={!summary.data || send.isPending || toSend.length === 0}
            onClick={() => send.mutate()}
          >
            {send.isPending ? 'Sending…' : `Send late and undertime to leave credits (${toSend.length})`}
          </Button>
        )}
      </section>
      <ErrorNote error={summary.error ?? send.error} />
      {send.data && (
        <p className="notice info" role="status">
          Sent for <b>{send.data.sent}</b> people. Sending this month again replaces it.
        </p>
      )}
      {problems > 0 && (
        <p className="notice">
          {problems} {problems === 1 ? 'person has' : 'people have'} a missing punch this month. Fix those
          first.
        </p>
      )}
      {summary.isPending && valid && <Loading />}
      {summary.data && (
        <DataTable
          rows={rows}
          rowKey={(r) => r.employeeId}
          columns={[
            {
              header: 'Name',
              cell: (r) => (
                <Link className="text-brand hover:underline" to={`/dtr?who=${r.employeeId}&month=${month}`}>
                  {r.name}
                </Link>
              ),
            },
            { header: 'Division', cell: (r) => <DivisionTag code={r.divisionCode} name={r.divisionName} /> },
            {
              header: 'Late',
              cell: (r) => (r.lateMinutes ? `${r.lateMinutes} min (${r.lateDays} days)` : ''),
            },
            { header: 'Undertime', cell: (r) => (r.undertimeMinutes ? `${r.undertimeMinutes} min` : '') },
            { header: 'Absent', cell: (r) => r.absentDays || '' },
            {
              header: 'Missing punch',
              cell: (r) =>
                r.missingPunchDays ? <span className="text-danger">{r.missingPunchDays} days</span> : '',
            },
            { header: 'Leave', cell: (r) => r.leaveDays || '' },
            {
              header: 'Sent to credits',
              cell: (r) =>
                r.employmentType === 'COS'
                  ? 'COS (no VL)'
                  : !r.linked
                    ? 'Not linked'
                    : r.sentMinutes === null
                      ? ''
                      : hoursMinutes(r.sentMinutes) || '0',
            },
          ]}
        />
      )}
    </AppShell>
  );
}
