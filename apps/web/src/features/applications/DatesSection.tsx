/*
 * 6.C Inclusive dates on the File leave page, as in the GAS app: the calendar, the count of working
 * days applied for (and the credit days on a compressed week), and a tick box for each half day.
 */
import { formatInclusiveDates, formatLongDate } from '@leave/shared';
import { DatePicker } from './DatePicker';

interface Props {
  dates: string[];
  onDates: (dates: string[]) => void;
  holidays: Map<string, string>;
  today: string;
  isWorkday: (date: string) => boolean;
  days: { workDates: string[]; workingDays: number };
  creditTaken: number | null;
  halfDays: string[];
  onHalfDays: (dates: string[]) => void;
  errors: Record<string, string>;
}

export function DatesSection(props: Props) {
  const { dates, days, creditTaken, halfDays, errors } = props;
  const working = days.workingDays;
  const toggleHalf = (d: string) =>
    props.onHalfDays(halfDays.includes(d) ? halfDays.filter((x) => x !== d) : [...halfDays, d].sort());
  return (
    <div>
      <div className="section-title mt-2 mb-3">6.C Inclusive dates</div>
      <DatePicker
        value={dates}
        onChange={props.onDates}
        holidays={props.holidays}
        today={props.today}
        isWorkday={props.isWorkday}
      />
      <div className="days-summary" aria-live="polite">
        {dates.length ? (
          <>
            <b>{working}</b> working day{working === 1 ? '' : 's'} applied for · {formatInclusiveDates(dates)}
            {creditTaken !== null && creditTaken !== working && (
              <div className="text-[0.8125rem]">
                Takes <b>{creditTaken}</b> days of leave credit: on a compressed week a day counts as 1.25 and
                a half day as 0.625.
              </div>
            )}
            {days.workDates.length !== dates.length && (
              <div className="text-[0.8125rem] text-ink-2">
                Days off and holidays you picked are not counted.
              </div>
            )}
          </>
        ) : (
          'No dates picked yet.'
        )}
      </div>
      {errors.dates && <p className="mt-1 text-xs text-danger">{errors.dates}</p>}
      {days.workDates.length > 0 && (
        <div className="mt-2.5">
          <div className="mb-1.5 text-[0.8125rem] font-medium">
            Half days <span className="font-normal text-ink-2">(tick a day you take only half of)</span>
          </div>
          <div className="type-grid">
            {days.workDates.map((d) => (
              <label key={d} className="choice">
                <input type="checkbox" checked={halfDays.includes(d)} onChange={() => toggleHalf(d)} />
                <span>{formatLongDate(d)}: half day</span>
              </label>
            ))}
          </div>
          {errors['details.halfDays'] && <p className="text-xs text-danger">{errors['details.halfDays']}</p>}
        </div>
      )}
    </div>
  );
}
