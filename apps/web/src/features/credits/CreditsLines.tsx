/*
 * One person's credits table, as the GAS app's CreditsTable: each kind of leave with what was earned,
 * used, is on hold and is left, in working days, with a note on how it was worked out. On phones each
 * row becomes a block of four figures. Used on My leave and in HR's details.
 */
import { formatLongDate, type CreditsDto } from '@leave/shared';
import { days } from './credits.api';

export function CreditsLines({ credits }: { credits: CreditsDto }) {
  return (
    <div className="card table-wrap">
      <table className="grid credits">
        <thead>
          <tr>
            <th>Leave</th>
            <th className="num">Earned</th>
            <th className="num">Used</th>
            <th className="num">On hold</th>
            <th className="num">Available</th>
          </tr>
        </thead>
        <tbody>
          {credits.lines.map((line) => (
            <tr key={line.code}>
              <td>
                <div>{line.label}</div>
                <div className="cell-sub">{line.note}</div>
              </td>
              <td className="num" data-label="Earned">
                {days(line.earned)}
              </td>
              <td className="num" data-label="Used">
                {days(line.used)}
              </td>
              <td className="num" data-label="On hold">
                {days(line.onHold)}
              </td>
              <td className="num" data-label="Available">
                <b className={line.available <= 0 ? 'neg' : undefined}>{days(line.available)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The line under the table, in the GAS app's words. */
export function creditsCaption(credits: CreditsDto): string {
  if (credits.employmentType === 'COS') {
    return 'CTO comes from the overtime credits (COC) HR records. Wellness leave is 5 days a year.';
  }
  const balance = credits.asOf
    ? `From the leave card balance as of ${formatLongDate(credits.asOf)}, plus monthly earnings, less approved leave.`
    : 'HR has not entered your balance from the leave card yet.';
  return `${balance} CTO comes from the overtime credits (COC) HR records.`;
}
