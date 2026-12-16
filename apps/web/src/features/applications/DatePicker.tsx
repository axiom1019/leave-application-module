/*
 * 6.C Inclusive dates, ported from the GAS app's Calendar.tsx. Click a day to add or remove it;
 * Shift-click (or "Select range from last picked day") adds every working day from the last one
 * picked. Days off and holidays are shown but not counted.
 */
import { useState } from 'react';
import { dateRange, normalizeDates } from '@leave/shared';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface DatePickerProps {
  value: string[];
  onChange: (dates: string[]) => void;
  holidays: Map<string, string>;
  today: string;
  isWorkday: (date: string) => boolean;
}

export function DatePicker({ value, onChange, holidays, today, isWorkday }: DatePickerProps) {
  const [month, setMonth] = useState(() => (value[0] ?? today).slice(0, 7));
  const [anchor, setAnchor] = useState<string | null>(null);
  const [rangeMode, setRangeMode] = useState(false);
  const selected = new Set(value);

  const [y, m] = month.split('-').map(Number) as [number, number];
  const startDow = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array<null>(startDow).fill(null),
    ...Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];
  const shift = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));

  const click = (day: string, withShift: boolean) => {
    if ((withShift || rangeMode) && anchor) {
      const [a, b] = anchor < day ? [anchor, day] : [day, anchor];
      // A range adds working days only; weekends and holidays inside it stay out.
      const add = dateRange(a, b).filter((d) => isWorkday(d) && !holidays.has(d));
      onChange(normalizeDates([...value, ...add]));
      setAnchor(null);
      setRangeMode(false);
      return;
    }
    onChange(selected.has(day) ? value.filter((d) => d !== day) : normalizeDates([...value, day]));
    setAnchor(day);
  };

  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month">
          ‹
        </button>
        <b aria-live="polite">
          {MONTHS[m - 1]} {y}
        </b>
        <button type="button" onClick={() => shift(1)} aria-label="Next month">
          ›
        </button>
      </div>
      <div className="cal-grid">
        {DOW.map((d) => (
          <div key={d} className="cal-dow">
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) {
            return (
              <button
                key={`e${i}`}
                type="button"
                className="cal-day"
                disabled
                aria-hidden="true"
                tabIndex={-1}
              />
            );
          }
          const holiday = holidays.get(day);
          const off = !isWorkday(day);
          const cls = [
            'cal-day',
            off ? 'off' : '',
            holiday ? 'hol' : '',
            selected.has(day) ? 'sel' : '',
            day === today ? 'today' : '',
          ];
          return (
            <button
              key={day}
              type="button"
              className={cls.join(' ')}
              aria-pressed={selected.has(day)}
              title={holiday ?? (off ? 'Day off' : undefined)}
              aria-label={`${day}${holiday ? `, holiday: ${holiday}` : ''}`}
              onClick={(event) => click(day, event.shiftKey)}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="cal-legend">
        <span>
          <i style={{ background: 'var(--color-brand)' }} />
          Picked
        </span>
        <span>
          <i
            style={{ background: 'var(--color-danger-wash)', border: '1px solid var(--color-danger-line)' }}
          />
          Holiday
        </span>
        <span>
          <i style={{ background: 'var(--color-subtle)', border: '1px solid var(--color-line)' }} />
          Day off
        </span>
      </div>
      <div className="actions mt-2">
        <button
          type="button"
          className="btn"
          disabled={!anchor}
          onClick={() => setRangeMode(true)}
          aria-pressed={rangeMode}
        >
          {rangeMode ? 'Now click the last day' : 'Select range from last picked day'}
        </button>
        {value.length > 0 && (
          <button type="button" className="btn" onClick={() => onChange([])}>
            Clear dates
          </button>
        )}
      </div>
      <p className="mt-1.5 text-[0.8125rem] text-ink-2">
        Click a day to pick it, or click a start day and Shift-click the end day to pick every working day in
        between.
      </p>
    </div>
  );
}
