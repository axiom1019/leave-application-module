/*
 * The table used by My applications, Inbox and HR's list: number, name, type, dates, days, status.
 * Clicking a row opens the application. `extra` adds a column of buttons (e.g. Cancel).
 */
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ApplicationSummary } from '@leave/shared';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';

interface Props {
  rows: ApplicationSummary[];
  emptyText: string;
  showApplicant?: boolean;
  extra?: { header: string; cell: (row: ApplicationSummary) => ReactNode };
}

export function ApplicationsTable({ rows, emptyText, showApplicant = false, extra }: Props) {
  const navigate = useNavigate();
  const columns: Column<ApplicationSummary>[] = [
    { header: 'Number', cell: (row) => <span className="whitespace-nowrap">{row.applicationId}</span> },
  ];
  if (showApplicant) {
    columns.push({ header: 'Applicant', cell: (row) => row.applicantName });
    columns.push({ header: 'Division', cell: (row) => row.divisionName });
  }
  columns.push(
    { header: 'Leave', cell: (row) => row.leaveTypeLabel },
    { header: 'Dates', cell: (row) => row.inclusiveDates },
    { header: 'Days', cell: (row) => row.workingDays },
    {
      header: 'Status',
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <StatusBadge status={row.status} />
          {row.waitingFor && <span className="text-xs text-muted">{row.waitingFor}</span>}
        </div>
      ),
    },
  );
  if (extra !== undefined) {
    columns.push(extra);
  }
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.applicationId}
      emptyText={emptyText}
      onRowClick={(row) => navigate(`/applications/${row.applicationId}`)}
    />
  );
}
