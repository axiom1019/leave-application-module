/*
 * "Leave calendar" (HR, the administrator, the Regional Director and the Supervising AO), ported from the
 * GAS app's LeaveCalendarPage: like the office's "Monitoring of Leave of Absence" sheet, filled in from
 * the applications. HR opens an application from a day; the others only see the pop-up. It is the first
 * page (dashboard) of ADMIN, the Supervising AO and the RD, so it opens on this month, marks today, and
 * shows how many applications wait for the person's action.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatLongDate, LEAVE_SHORT, LEAVE_TYPES, roleSet, seesLeave } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { downloadText } from '../../lib/download';
import { adminKeys, getBootstrap } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';
import { calendarKeys, getCalendar } from './calendar.api';
import { CalendarTable, chipStyle } from './CalendarTable';
import { CalendarTip, type Tip } from './CalendarTip';
import { buildView, calendarCsv, fmt, monthLabel, shiftMonth } from './calendarView';

const noYear = (date: string) => formatLongDate(date).replace(/, \d{4}$/, '');

export function LeaveCalendarPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const bootstrap = useQuery({ queryKey: adminKeys.bootstrap, queryFn: getBootstrap });
  const today = bootstrap.data?.today ?? new Date().toISOString().slice(0, 10);
  const [picked, setMonth] = useState<string | null>(null);
  const month = picked ?? today.slice(0, 7);
  const query = useQuery({ queryKey: calendarKeys.month(month), queryFn: () => getCalendar(month) });
  const [division, setDivision] = useState('');
  const [search, setSearch] = useState('');
  const [approvedOnly, setApprovedOnly] = useState(false);
  const [onlyOnLeave, setOnlyOnLeave] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  // Leave officers and the viewer open the application; the RD and the SAO only see the pop-up.
  const canOpen = seesLeave(roleSet(me?.employee.roles ?? []));

  const data = query.data;
  const view = useMemo(
    () => (data ? buildView(data, { division, query: search, approvedOnly, onlyOnLeave }) : null),
    [data, division, search, approvedOnly, onlyOnLeave],
  );
  const divisions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of data?.people ?? []) {
      if (!seen.has(p.divisionId)) seen.set(p.divisionId, p.divisionName);
    }
    return [...seen.entries()];
  }, [data]);

  const input = 'input';
  return (
    <AppShell
      title="Leave calendar"
      description={`Who is on leave each working day, by division, filled in from the applications. Point at a day to see the leave.${canOpen ? ' Click it to open the application.' : ''}`}
    >
      {me?.isSignatory && (
        <div className="notice info">
          {me.inboxCount > 0 ? (
            <Link to="/inbox" className="font-medium">
              {me.inboxCount} application{me.inboxCount === 1 ? ' is' : 's are'} waiting for your action.
            </Link>
          ) : (
            'Nothing is waiting for your action.'
          )}
        </div>
      )}
      {me?.isOicToday && <div className="notice info">You are the OIC Regional Director today.</div>}
      <div className="flex flex-wrap justify-end gap-3">
        <Button
          variant="secondary"
          disabled={!view}
          onClick={() => data && view && downloadText(calendarCsv(data, view), `Leave calendar ${month}.csv`)}
        >
          Download for Sheets (CSV)
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            aria-label="Previous month"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            ‹
          </Button>
          <b className="min-w-36 text-center">{monthLabel(month)}</b>
          <Button variant="secondary" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
            ›
          </Button>
          {month !== today.slice(0, 7) && (
            <Button variant="secondary" onClick={() => setMonth(null)}>
              This month
            </Button>
          )}
        </div>
        <label className="field max-w-full">
          <span className="lbl">Division</span>
          <select
            className={`${input} w-auto! max-w-full`}
            value={division}
            onChange={(e) => setDivision(e.target.value)}
          >
            <option value="">All divisions</option>
            {divisions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field min-w-48 flex-1">
          <span className="lbl">Search</span>
          <input
            type="search"
            className={input}
            placeholder="Search name or position"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={approvedOnly} onChange={(e) => setApprovedOnly(e.target.checked)} />
          Approved leave only
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={onlyOnLeave} onChange={(e) => setOnlyOnLeave(e.target.checked)} />
          Only staff with leave this month
        </label>
      </div>
      <ErrorNote error={query.error} />

      {data && view && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              [String(view.staffOnLeave), 'staff on leave'],
              [fmt(view.dayCount), 'days of leave'],
              view.busiest
                ? [String(view.busiest[1]), `out on ${noYear(view.busiest[0])}, the busiest day`]
                : ['0', 'nobody out this month'],
            ].map(([n, label]) => (
              <div key={label} className="card p-3">
                <b className="block text-2xl">{n}</b>
                <span className="text-sm text-muted">{label}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Legend">
            {view.codes.map((c) => (
              <span key={c} className="flex items-center gap-1">
                <span className="rounded border px-1 text-xs font-semibold" style={chipStyle(c, false)}>
                  {LEAVE_SHORT[c]}
                </span>
                {LEAVE_TYPES.find((t) => t.code === c)?.label}
              </span>
            ))}
            {!approvedOnly && (
              <span className="flex items-center gap-1">
                <span className="rounded border px-1 text-xs font-semibold" style={chipStyle('VL', true)}>
                  VL
                </span>
                Dashed: not yet approved
              </span>
            )}
          </div>
          <p className="phone-only text-sm text-muted">Swipe the table sideways to see every day.</p>
          <CalendarTable
            data={data}
            view={view}
            today={today}
            onTip={(el, t) => {
              const box = el.getBoundingClientRect();
              setTip({ ...t, x: box.left + box.width / 2, y: box.bottom });
            }}
            onHide={() => setTip(null)}
            onOpen={canOpen ? (id) => navigate(`/applications/${id}`) : undefined}
          />
          {data.days.some((d) => d.holiday) && (
            <p className="text-sm text-muted">
              Holidays (shaded):{' '}
              {data.days
                .filter((d) => d.holiday)
                .map((d) => `${noYear(d.date)} ${d.holiday}`)
                .join(' · ')}
            </p>
          )}
        </>
      )}
      {!data && query.isPending && (
        <p className="text-sm text-muted" role="status">
          Loading…
        </p>
      )}
      {tip && data && <CalendarTip tip={tip} app={data.applications[tip.applicationId]} />}
    </AppShell>
  );
}
