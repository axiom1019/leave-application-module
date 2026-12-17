/*
 * 6.A Type of leave as the GAS app shows it: a card for each type this person may take, with how much
 * is left beside it (types with nothing left are greyed out), the basis in law under it, and a note
 * with the balance of the type picked. "Others" asks what the leave is.
 */
import { leaveTypesFor, type CreditsDto, type EmployeeDto, type LeaveTypeCode } from '@leave/shared';

interface Props {
  employee: EmployeeDto;
  credits: CreditsDto | undefined;
  type: LeaveTypeCode | '';
  onType: (type: LeaveTypeCode) => void;
  other: string;
  onOther: (text: string) => void;
  errors: Record<string, string>;
}

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

export function LeaveTypeChoices({ employee, credits, type, onType, other, onOther, errors }: Props) {
  const lineOf = (code: string) => credits?.lines.find((line) => line.code === code);
  const balanceOf = (code: string): { left: number; text: string; muted?: boolean } | null => {
    if (code === 'CTO') {
      const line = lineOf('CTO');
      if (!line) {
        return null;
      }
      const hours = Math.max(0, line.available) * 8;
      return { left: line.available, text: `${fmt(hours)} hour${hours === 1 ? '' : 's'} left` };
    }
    // Forced leave needs both its yearly 5 days and VL to take it from.
    const lines = (code === 'FL' ? ['FL', 'VL'] : [code]).map(lineOf);
    if (lines.some((line) => !line)) {
      return null;
    }
    // VL and SL count only once HR has entered the leave card balance.
    if ((code === 'VL' || code === 'SL' || code === 'FL') && !credits?.asOf) {
      return { left: 1, text: 'balance not entered yet', muted: true };
    }
    if (code === 'SL') {
      // Sick leave beyond its balance comes out of vacation leave (CSC rules).
      const left = Math.max(0, lines[0]?.available ?? 0) + Math.max(0, lineOf('VL')?.available ?? 0);
      return { left, text: `${fmt(left)} day${left === 1 ? '' : 's'} left, counting vacation leave` };
    }
    const left = Math.min(...lines.map((line) => line?.available ?? 0));
    return { left, text: `${fmt(left)} day${left === 1 ? '' : 's'} left` };
  };
  // Forced leave is charged to VL, and sick leave beyond its balance too, so show both.
  const picked = (credits?.lines ?? []).filter(
    (l) => l.code === type || ((type === 'FL' || type === 'SL') && l.code === 'VL'),
  );

  return (
    <>
      <div className="section-title">6.A Type of leave</div>
      <div className="type-grid" role="radiogroup" aria-label="Type of leave">
        {leaveTypesFor(employee).map((t) => {
          const balance = balanceOf(t.code);
          const empty = balance !== null && balance.left <= 0;
          return (
            <label
              key={t.code}
              className={`choice${empty ? ' is-empty' : ''}`}
              title={empty ? 'No credits left for this leave' : undefined}
            >
              <input
                type="radio"
                name="leaveType"
                checked={type === t.code}
                disabled={empty}
                onChange={() => onType(t.code)}
              />
              <span>
                {t.label}
                {balance && (
                  <span className={`left${empty || balance.muted ? ' none' : ''}`}>
                    {empty ? 'No credits left' : balance.text}
                  </span>
                )}
                {t.basis && <small>{t.basis}</small>}
              </span>
            </label>
          );
        })}
      </div>
      {errors.leaveType && <p className="text-xs text-danger">{errors.leaveType}</p>}
      {picked.map((line) => (
        <div key={line.code} className={`notice ${line.available > 0 ? 'info' : ''}`}>
          <b>{line.label}:</b> {line.available} day{line.available === 1 ? '' : 's'} available
          {line.onHold ? `, after ${line.onHold} on hold in other applications` : ''}.{' '}
          <span className="text-ink-2">{line.note}</span>
        </div>
      ))}
      {type === 'OTHERS' && (
        <div className="field">
          <label className="lbl" htmlFor="leave-other">
            Others (specify)
          </label>
          <input
            id="leave-other"
            className="input"
            value={other}
            maxLength={120}
            aria-invalid={errors.leaveTypeOther ? true : undefined}
            onChange={(e) => onOther(e.target.value)}
          />
          {errors.leaveTypeOther && <p className="err">{errors.leaveTypeOther}</p>}
        </div>
      )}
    </>
  );
}
