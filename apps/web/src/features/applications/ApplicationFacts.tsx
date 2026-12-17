/*
 * The left half of the application page, as in the GAS app: the status and who it waits for, then
 * the office, position and salary, and items 6.A to 6.D (with the credits left for the signatories), with HR's remarks and a cancel reason if any.
 */
import {
  formatLongDate,
  LOCATION_CHOICES,
  OTHER_PURPOSE_CHOICES,
  SICK_CHOICES,
  SL_FROM_VL,
  STUDY_CHOICES,
  type ApplicationDetail,
} from '@leave/shared';
import { StatusBadge } from '../../components/ui/StatusBadge';

function detailsText(app: ApplicationDetail): string {
  const d = app.details;
  const parts: string[] = [];
  if (d.location) parts.push(`${LOCATION_CHOICES[d.location]}${d.locationText ? `: ${d.locationText}` : ''}`);
  if (d.sick) parts.push(SICK_CHOICES[d.sick]);
  if (d.illness) parts.push(`Illness: ${d.illness}`);
  if (d.study) parts.push(STUDY_CHOICES[d.study]);
  if (d.otherPurpose) parts.push(OTHER_PURPOSE_CHOICES[d.otherPurpose]);
  if (d.purpose) parts.push(`Purpose: ${d.purpose}`);
  if (d.hours) parts.push(`${d.hours} hours of CTO`);
  if (d.halfDays?.length) parts.push(`Half days: ${d.halfDays.map(formatLongDate).join(', ')}`);
  return parts.join(' · ') || '—';
}

export function ApplicationFacts({ app }: { app: ApplicationDetail }) {
  return (
    <div>
      <div className="mb-3">
        <StatusBadge status={app.status} />
        {app.waitingFor && <span className="text-[0.8125rem] text-ink-2"> · {app.waitingFor}</span>}
      </div>
      <dl className="kv">
        <dt>Office</dt>
        <dd>{app.office}</dd>
        <dt>Position · salary</dt>
        <dd>
          {app.position}
          {app.salary ? ` · ${app.salary}` : ''}
        </dd>
        <dt>6.A Type of leave</dt>
        <dd>{app.leaveTypeLabel}</dd>
        <dt>6.B Details</dt>
        <dd>{detailsText(app)}</dd>
        <dt>6.C Inclusive dates</dt>
        <dd>
          {app.inclusiveDates}
          <div className="text-[0.8125rem] text-ink-2">
            {app.workingDays} working day{app.workingDays === 1 ? '' : 's'}
          </div>
        </dd>
        {app.creditsLeft.length > 0 && (
          <>
            <dt>Credits left</dt>
            <dd>
              {app.creditsLeft.map((row) => (
                <div key={row.label}>
                  {row.label}:{' '}
                  {row.note ? (
                    <span className="text-ink-2">{row.note}</span>
                  ) : (
                    <>
                      <strong>{row.before}</strong> {row.unit} left · this application {row.thisApplication} ·
                      after <strong className={row.after < 0 ? 'text-danger' : undefined}>{row.after}</strong>
                    </>
                  )}
                </div>
              ))}
              <div className="text-[0.8125rem] text-ink-2">
                Other pending applications are already taken off.
                {app.leaveType === 'SL' && ` ${SL_FROM_VL}`}
              </div>
            </dd>
          </>
        )}
        <dt>6.D Commutation</dt>
        <dd>{app.commutation === 'REQUESTED' ? 'Requested' : 'Not requested'}</dd>
        {app.hrRemarks && (
          <>
            <dt>HR remarks</dt>
            <dd>{app.hrRemarks}</dd>
          </>
        )}
        {app.cancelReason && (
          <>
            <dt>Cancel reason</dt>
            <dd>{app.cancelReason}</dd>
          </>
        )}
      </dl>
    </div>
  );
}
