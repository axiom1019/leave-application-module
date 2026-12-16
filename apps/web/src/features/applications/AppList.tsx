/*
 * A list of applications as the GAS app shows them: the leave type (or the applicant), its dates and
 * days, the number and filing date, and the status with who it waits for. Each row opens the
 * application. Used on My leave, For my action and All applications.
 */
import { Link } from 'react-router-dom';
import { formatLongDate, type ApplicationSummary } from '@leave/shared';
import { StatusBadge } from '../../components/ui/StatusBadge';

interface AppListProps {
  items: ApplicationSummary[];
  empty: string;
  showApplicant?: boolean;
}

export function AppList({ items, empty, showApplicant = false }: AppListProps) {
  if (items.length === 0) {
    return <div className="empty">{empty}</div>;
  }
  return (
    <ul className="list">
      {items.map((app) => (
        <li key={app.applicationId}>
          <Link to={`/applications/${app.applicationId}`} className="row-btn">
            <span>
              <span className="title">{showApplicant ? app.applicantName : app.leaveTypeLabel}</span>
              <span className="meta">
                {' '}
                · {app.inclusiveDates} · {app.workingDays} day{app.workingDays === 1 ? '' : 's'}
              </span>
              <div className="meta">
                {app.applicationId}
                {showApplicant ? ` · ${app.divisionCode || app.divisionName} · ${app.leaveTypeLabel}` : ''} ·
                filed {formatLongDate(app.filedOn)}
              </div>
            </span>
            <span className="side">
              <StatusBadge status={app.status} />
              {app.waitingFor && <div className="meta">{app.waitingFor}</div>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
