/*
 * The calendar grid: names down the side grouped by division, working days across, a coloured chip
 * per day of leave (dashed while not yet approved), totals per leave type, and people out per day.
 */
import type { CSSProperties } from 'react';
import {
  formatLongDate,
  LEAVE_SHORT,
  weekday,
  type LeaveCalendarDto,
  type LeaveTypeCode,
} from '@leave/shared';
import type { Tip } from './CalendarTip';
import { colour, fmt, WEEKDAY, type CalendarView, type Person } from './calendarView';

export function chipStyle(code: LeaveTypeCode, pending: boolean): CSSProperties {
  const [ink, wash] = colour(code);
  return pending
    ? { color: ink, background: 'var(--color-surface)', borderColor: ink, borderStyle: 'dashed' }
    : { color: ink, background: wash, borderColor: wash };
}

type Days = LeaveCalendarDto['days'];
interface Handlers {
  onTip: (el: HTMLElement, tip: Omit<Tip, 'x' | 'y'>) => void;
  onHide: () => void;
  onOpen?: (applicationId: string) => void;
}

const dayClass = (d: Days[number], today: string) =>
  [
    weekday(d.date) === 1 ? 'border-l-2 border-l-faint' : '',
    d.holiday ? 'bg-subtle' : '',
    d.date === today ? 'bg-brand-wash' : '',
  ].join(' ');

function Chip(
  props: Handlers & {
    code: LeaveTypeCode;
    half: boolean;
    pending: boolean;
    appId: string;
    person: Person;
    date: string;
  },
) {
  const { code, half, pending, appId, person, date } = props;
  const tip = (el: HTMLElement) => props.onTip(el, { person, date, applicationId: appId, half });
  return (
    <button
      type="button"
      className={`rounded border px-1 text-xs leading-5 font-semibold ${props.onOpen ? 'cursor-pointer' : 'cursor-default'}`}
      aria-label={`${person.name}, ${LEAVE_SHORT[code]}${half ? ', half day' : ''}, ${formatLongDate(date)}`}
      onMouseEnter={(e) => tip(e.currentTarget)}
      onFocus={(e) => tip(e.currentTarget)}
      onMouseLeave={props.onHide}
      onBlur={props.onHide}
      onClick={() => props.onOpen?.(appId)}
      style={chipStyle(code, pending)}
    >
      {LEAVE_SHORT[code]}
      {half && <sup>½</sup>}
    </button>
  );
}

export function CalendarTable(
  props: Handlers & { data: LeaveCalendarDto; view: CalendarView; today: string },
) {
  const { data, view, today } = props;
  const pending = (id: string) => data.applications[id]?.status !== 'APPROVED';
  const name = 'sticky left-0 z-10 bg-white px-2 py-1 text-left font-normal min-w-44';
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-white">
      <table className="text-sm">
        <thead className="bg-subtle text-muted">
          <tr>
            <th className={`${name} bg-subtle font-medium`}>Name</th>
            {data.days.map((d) => (
              <th
                key={d.date}
                title={d.holiday || undefined}
                aria-current={d.date === today ? 'date' : undefined}
                className={`min-w-9 px-1 text-center font-medium ${dayClass(d, today)} ${d.date === today ? 'bg-brand! text-white!' : ''}`}
              >
                <span className={`block ${d.date === today ? 'font-semibold text-white' : 'text-ink'}`}>
                  {Number(d.date.slice(8))}
                </span>
                <small className="text-xs">{d.date === today ? 'Today' : WEEKDAY[weekday(d.date)]}</small>
              </th>
            ))}
            {view.codes.map((c) => (
              <th key={c} className="px-2 text-center font-medium">
                {LEAVE_SHORT[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.groups.map((g) => (
            <GroupRows key={g.name} group={g} {...props} pending={pending} nameClass={name} />
          ))}
          {view.people.length === 0 && (
            <tr>
              <td colSpan={data.days.length + view.codes.length + 1} className="p-6 text-muted">
                Nobody matches.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot className="border-t border-line">
          <tr>
            <th className={`${name} font-medium`}>On leave</th>
            {data.days.map((d) => (
              <td key={d.date} className={`text-center ${dayClass(d, '')}`}>
                {view.perDay.get(d.date) || ''}
              </td>
            ))}
            {view.codes.map((c) => (
              <td key={c} className="px-2 text-center">
                {fmt(view.people.reduce((n, p) => n + (view.totals(p)[c] ?? 0), 0))}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function GroupRows(
  props: Handlers & {
    group: CalendarView['groups'][number];
    data: LeaveCalendarDto;
    view: CalendarView;
    today: string;
    pending: (id: string) => boolean;
    nameClass: string;
  },
) {
  const { group, data, view, today, nameClass } = props;
  return (
    <>
      <tr className="border-t border-line bg-subtle">
        <th scope="rowgroup" className={`${nameClass} bg-subtle font-semibold`}>
          {group.name}
          {group.code && group.code !== group.name ? (
            <span className="text-muted"> ({group.code})</span>
          ) : null}
        </th>
        <td colSpan={data.days.length + view.codes.length} />
      </tr>
      {group.people.map((p) => {
        const totals = view.totals(p);
        return (
          <tr key={p.employeeId} className="border-t border-line">
            <th scope="row" className={nameClass}>
              <b className="block">{p.name}</b>
              <small className="text-xs text-muted">
                {p.position}
                {p.employmentType === 'COS' ? ' · COS' : ''}
                {!p.isActive ? ' · inactive' : ''}
              </small>
            </th>
            {data.days.map((d) => (
              <td key={d.date} className={`px-0.5 text-center ${dayClass(d, today)}`}>
                {p.days
                  .filter((x) => x.date === d.date)
                  .map((x) => (
                    <Chip
                      key={x.applicationId}
                      code={view.codeOf(x.applicationId)}
                      half={x.half}
                      pending={props.pending(x.applicationId)}
                      appId={x.applicationId}
                      person={p}
                      date={d.date}
                      onTip={props.onTip}
                      onHide={props.onHide}
                      onOpen={props.onOpen}
                    />
                  ))}
              </td>
            ))}
            {view.codes.map((c) => (
              <td key={c} className="px-2 text-center">
                {totals[c] ? fmt(totals[c]) : ''}
              </td>
            ))}
          </tr>
        );
      })}
    </>
  );
}
