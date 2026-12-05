/*
 * The pop-up over a day of leave: the leave type, the person, the day, the inclusive dates and status.
 */
import type { CSSProperties } from 'react';
import { formatLongDate, LEAVE_SHORT, type LeaveCalendarDto } from '@leave/shared';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { colour, fmt, type Person } from './calendarView';

export interface Tip {
  x: number;
  y: number;
  person: Person;
  date: string;
  applicationId: string;
  half: boolean;
}

export function CalendarTip({
  tip,
  app,
}: {
  tip: Tip;
  app: LeaveCalendarDto['applications'][string] | undefined;
}) {
  if (app === undefined) {
    return null;
  }
  const [ink, wash] = colour(app.leaveType);
  const left = Math.max(12, Math.min(tip.x - 150, window.innerWidth - 312));
  const below = tip.y + 220 < window.innerHeight;
  const style: CSSProperties = below
    ? { left, top: tip.y + 8 }
    : { left, bottom: window.innerHeight - tip.y + 40 };
  const row = (label: string, value: React.ReactNode) => (
    <>
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </>
  );
  return (
    <div
      role="tooltip"
      className="fixed z-50 w-[300px] overflow-hidden rounded-lg border border-line bg-white text-sm shadow-lg"
      style={style}
    >
      <div className="flex justify-between px-3 py-2" style={{ background: wash, color: ink }}>
        <b>{app.leaveTypeLabel}</b>
        <span>{LEAVE_SHORT[app.leaveType]}</span>
      </div>
      <div className="flex flex-col gap-1 p-3">
        <b>{tip.person.name}</b>
        <div className="text-xs text-muted">
          {[tip.person.position, tip.person.divisionCode || tip.person.divisionName]
            .filter(Boolean)
            .join(' · ')}
        </div>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {row('This day', `${formatLongDate(tip.date)}${tip.half ? ' (half day)' : ''}`)}
          {row('Inclusive dates', app.inclusiveDates)}
          {row('Working days', fmt(app.workingDays))}
          {row('Status', <StatusBadge status={app.status} />)}
          {row('Application', `${app.applicationId}, filed ${formatLongDate(app.filedOn)}`)}
        </dl>
      </div>
    </div>
  );
}
