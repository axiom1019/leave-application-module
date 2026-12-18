/*
 * "My DTR": a month of the Daily Time Record from the biometric uploads, with late and undertime
 * worked out (dtrRules in @leave/shared). HR and the administrator can pick anyone. Print (or PDF) gives
 * CS Form 48, two copies on one page. Approved leave comes from the leave applications; Travel Orders and
 * Locator Slips are added below the table.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  isDtrOfficer,
  roleSet,
  seesDtr,
  DAY_PART_LABELS,
  DTR_STATUS_LABELS,
  TRAVEL_KIND_SHORT,
  halfLabel,
  hoursMinutes,
  manilaDate,
  MONTH_NAMES,
  printsByQuincena,
  type DtrDayDto,
  type DtrHalf,
  type PunchField,
} from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Loading } from '../../components/ui/Loading';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { adminKeys, getEmployees } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';
import { printHtml } from '../../lib/print';
import { dtrKeys, dtrPdfUrl, getDtr, getDtrForm } from './attendance.api';
import { FixPunchesModal } from './FixPunchesModal';
import { TravelMarks } from './TravelMarks';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A punch time; times HR changed by hand are bold, as on the printed DTR. */
function punch(day: DtrDayDto, field: PunchField) {
  return day.correctedTimes.includes(field) ? (
    <strong title="Changed by HR">{day[field]}</strong>
  ) : (
    day[field]
  );
}

function remarks(day: DtrDayDto): string {
  const leave = day.leave.map((l) => {
    const half = l.part === 'WHOLE_DAY' ? '' : ` (${DAY_PART_LABELS[l.part].toLowerCase()})`;
    return l.approved ? `${l.label}${half}` : `${l.label}${half}: filed, not yet signed`;
  });
  const travel = day.marks.map(
    (m) =>
      `${TRAVEL_KIND_SHORT[m.kind]} No. ${m.number}${m.part === 'WHOLE_DAY' ? '' : ` (${DAY_PART_LABELS[m.part]})`}`,
  );
  const parts = [...leave, ...travel];
  if (day.status === 'HOLIDAY') {
    parts.push(day.holidayName || 'Holiday');
  } else if (day.status === 'DAY_OFF' && day.weekday >= 1 && day.weekday <= 5) {
    parts.push('Compressed (day off)');
  } else if (day.status !== 'TRAVEL' && day.status !== 'LEAVE' && DTR_STATUS_LABELS[day.status]) {
    parts.push(DTR_STATUS_LABELS[day.status]);
  }
  if (day.schedule === 'MEMO_8_TO_5' && day.status !== 'HOLIDAY') {
    parts.push('Office memo: 8:00 to 5:00');
  }
  if (day.correction) {
    parts.push(`Corrected by ${day.correction.by}: ${day.correction.reason}`);
  }
  if (day.lateMinutes > 0) {
    parts.push(`Late ${day.lateMinutes} min`);
  }
  if (day.undertimeMinutes > 0) {
    parts.push(`Undertime ${day.undertimeMinutes} min`);
  }
  return parts.join(' · ');
}

export function DtrPage() {
  const { me } = useAuth();
  // The DTR officer sees and fixes anyone's DTR; the viewer only looks (Ace, 2026-12-18).
  const roles = roleSet(me?.employee.roles ?? []);
  const hr = seesDtr(roles);
  const canFix = isDtrOfficer(roles);
  // /dtr?who=<id>&month=YYYY-MM opens someone's month (links from the attendance summary).
  const [params] = useSearchParams();
  const [month, setMonth] = useState(() => params.get('month') ?? manilaDate(Date.now()).slice(0, 7));
  const [who, setWho] = useState(() => params.get('who') ?? 'me');
  const [fixing, setFixing] = useState<DtrDayDto | null>(null);
  // COS/JO print by quincena; start on the half today falls in.
  const [half, setHalf] = useState<DtrHalf>(() =>
    Number(manilaDate(Date.now()).slice(8, 10)) > 15 ? 'SECOND' : 'FIRST',
  );

  const employees = useQuery({ queryKey: adminKeys.employees, queryFn: getEmployees, enabled: hr });
  const options = useMemo(
    () =>
      (employees.data ?? [])
        .filter((e) => e.isActive && e.employeeId !== me?.employee.employeeId)
        .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
        .map((e) => ({ value: e.employeeId, label: `${e.lastName}, ${e.firstName}` })),
    [employees.data, me],
  );
  const validMonth = /^\d{4}-\d{2}$/.test(month);
  const dtr = useQuery({
    queryKey: dtrKeys.month(who, month),
    queryFn: () => getDtr(who, month),
    enabled: validMonth,
  });
  const [year, mon] = month.split('-').map(Number) as [number, number];
  const print = useMutation({
    mutationFn: () => getDtrForm(who, month, half),
    onSuccess: (form) => printHtml(form.html),
  });

  return (
    <AppShell
      title={who === 'me' ? 'My DTR' : 'Daily Time Record'}
      description="Your times in and out from the biometric device. Work starts at 7:00 AM and ends at 4:00 PM (6:00 PM on a compressed week), with lunch from 12:00 to 1:00. There is no grace period, and a late day can't earn COC or overtime."
    >
      <section className="card card-pad flex flex-wrap items-end gap-4">
        <TextField label="Month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        {hr && (
          <SelectField
            label="Person"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            options={[{ value: 'me', label: 'Me' }, ...options]}
          />
        )}
        {dtr.data && printsByQuincena(dtr.data.employmentType) && validMonth && (
          <SelectField
            label="Period (COS/JO print by quincena)"
            value={half}
            onChange={(e) => setHalf(e.target.value as DtrHalf)}
            options={[
              { value: 'FIRST', label: halfLabel(month, 'FIRST') },
              { value: 'SECOND', label: halfLabel(month, 'SECOND') },
            ]}
          />
        )}
        {dtr.data && (
          <div className="flex gap-2">
            <button
              type="button"
              className="btn primary"
              onClick={() => print.mutate()}
              disabled={print.isPending}
            >
              Print CS Form 48
            </button>
            <a href={dtrPdfUrl(who, month, half)} download className="btn">
              PDF
            </a>
          </div>
        )}
      </section>
      <ErrorNote error={dtr.error ?? print.error} />
      {dtr.isPending && validMonth && <Loading />}
      {dtr.data && (
        <>
          <p className="notice info" role="status">
            <b>{dtr.data.name}</b>
            {dtr.data.position && `, ${dtr.data.position}`} · {MONTH_NAMES[mon - 1]} {year}: late{' '}
            <b>{dtr.data.totals.lateMinutes}</b> min on {dtr.data.totals.lateDays} day(s), undertime{' '}
            <b>{dtr.data.totals.undertimeMinutes}</b> min, absent <b>{dtr.data.totals.absentDays}</b> day(s)
            {dtr.data.totals.leaveDays > 0 && (
              <>
                , on leave <b>{dtr.data.totals.leaveDays}</b> day(s)
              </>
            )}
            {dtr.data.totals.missingPunchDays > 0 && (
              <>
                , missing punch on <b>{dtr.data.totals.missingPunchDays}</b> day(s)
              </>
            )}
            .
          </p>
          {dtr.data.notLinked && (
            <p className="notice">
              This person is not linked to the biometric device yet. HR links them on the Upload biometrics
              page.
            </p>
          )}
          <p className="phone-only text-sm text-muted">Swipe the table sideways to see every column.</p>
          <DataTable
            stack={false}
            rows={dtr.data.days}
            rowKey={(d) => d.date}
            columns={[
              { header: 'Day', cell: (d) => `${Number(d.date.slice(8))} ${DAY_NAMES[d.weekday]}` },
              { header: 'AM in', cell: (d) => punch(d, 'amIn') },
              { header: 'AM out', cell: (d) => punch(d, 'amOut') },
              { header: 'PM in', cell: (d) => punch(d, 'pmIn') },
              { header: 'PM out', cell: (d) => punch(d, 'pmOut') },
              { header: 'Undertime (h:mm)', cell: (d) => hoursMinutes(d.lateMinutes + d.undertimeMinutes) },
              {
                header: 'Remarks',
                cell: (d) => (
                  <span
                    className={
                      d.status === 'ABSENT' || d.status === 'INCOMPLETE' || d.late
                        ? 'text-danger'
                        : 'text-muted'
                    }
                  >
                    {remarks(d)}
                  </span>
                ),
              },
              ...(canFix
                ? [
                    {
                      header: ' ',
                      cell: (d: DtrDayDto) => (
                        <button type="button" className="btn" onClick={() => setFixing(d)}>
                          Fix
                        </button>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          <FixPunchesModal employeeId={dtr.data.employeeId} day={fixing} onClose={() => setFixing(null)} />
          <TravelMarks who={who} marks={dtr.data.marks} canEdit={who === 'me' || canFix} />
        </>
      )}
    </AppShell>
  );
}
