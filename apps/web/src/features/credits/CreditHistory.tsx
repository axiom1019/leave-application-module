/*
 * Transaction details of one person's leave credits: pick a kind of leave and see every amount earned
 * (balance from the leave card, monthly earnings, yearly allowance, COC) and every amount deducted
 * (leave, late/undertime, COC that lapsed), oldest first, with the balance after each. The last balance
 * is the "Available" figure in the credits table. The last tab, "Leave applied", lists every leave the
 * person applied for, whatever its status. Used on My leave credits and in HR's details.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatLongDate, type ApplicationSummary, type CreditTransaction } from '@leave/shared';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import {
  creditKeys,
  days,
  getApplied,
  getCreditHistory,
  getMyApplied,
  getMyCreditHistory,
} from './credits.api';

const APPLIED = 'APPLIED';

export function CreditHistory({ employeeId, mine = false }: { employeeId: string; mine?: boolean }) {
  const history = useQuery({
    queryKey: mine ? creditKeys.myHistory : creditKeys.history(employeeId),
    queryFn: mine ? getMyCreditHistory : () => getCreditHistory(employeeId),
  });
  const applied = useQuery({
    queryKey: mine ? [...creditKeys.applied('me')] : creditKeys.applied(employeeId),
    queryFn: mine ? getMyApplied : () => getApplied(employeeId),
  });
  const [picked, setPicked] = useState('');
  const lines = history.data ?? [];
  const showApplied = picked === APPLIED;
  const shown = lines.find((line) => line.code === picked) ?? lines[0];

  return (
    <section className="flex flex-col gap-3">
      <h2 className="mt-4 text-base font-semibold">Transaction details</h2>
      <ErrorNote error={history.error ?? applied.error} />
      {history.isPending && <p className="text-sm text-muted">Loading…</p>}
      {shown && (
        <>
          <nav className="subtabs" aria-label="Kind of leave">
            {lines.map((line) => (
              <button
                key={line.code}
                type="button"
                aria-pressed={!showApplied && line.code === shown.code}
                onClick={() => setPicked(line.code)}
              >
                {line.label}
              </button>
            ))}
            <button type="button" aria-pressed={showApplied} onClick={() => setPicked(APPLIED)}>
              Leave applied
            </button>
          </nav>
          {showApplied ? (
            <AppliedTable rows={applied.data} pending={applied.isPending} />
          ) : (
            <>
              <p className="text-sm text-muted">
                {shown.note} Figures are working days; leave not yet decided already counts against the
                balance.
              </p>
              <DataTable<CreditTransaction>
                columns={[
                  {
                    header: 'Date',
                    cell: (row) => <span className="whitespace-nowrap">{formatLongDate(row.date)}</span>,
                  },
                  {
                    header: 'Transaction',
                    cell: (row) => (
                      <span>
                        {row.description} {row.onHold && <span className="pill PENDING">On hold</span>}
                      </span>
                    ),
                  },
                  {
                    header: 'Application',
                    cell: (row) => <span className="whitespace-nowrap">{row.reference}</span>,
                  },
                  {
                    header: 'Earned',
                    numeric: true,
                    cell: (row) => (row.earned > 0 ? days(row.earned) : ''),
                  },
                  {
                    header: 'Deducted',
                    numeric: true,
                    cell: (row) => (row.deducted > 0 ? days(row.deducted) : ''),
                  },
                  {
                    header: 'Balance',
                    numeric: true,
                    cell: (row) => <b className={row.balance < 0 ? 'neg' : undefined}>{days(row.balance)}</b>,
                  },
                ]}
                rows={shown.transactions}
                rowKey={(row) => `${row.date}|${row.reference}|${row.description}`}
                emptyText="No transactions yet."
              />
            </>
          )}
        </>
      )}
    </section>
  );
}

/** Every leave the person applied for, newest first, whatever its status. */
function AppliedTable({ rows, pending }: { rows: ApplicationSummary[] | undefined; pending: boolean }) {
  if (pending) {
    return <p className="text-sm text-muted">Loading…</p>;
  }
  return (
    <>
      <p className="text-sm text-muted">
        Every leave applied for, newest first, including leave that was disapproved or cancelled.
      </p>
      <DataTable<ApplicationSummary>
        columns={[
          {
            header: 'Filed on',
            cell: (row) => <span className="whitespace-nowrap">{formatLongDate(row.filedOn)}</span>,
          },
          {
            header: 'Application',
            cell: (row) => <span className="whitespace-nowrap">{row.applicationId}</span>,
          },
          { header: 'Leave', cell: (row) => row.leaveTypeLabel },
          { header: 'Dates', cell: (row) => row.inclusiveDates },
          { header: 'Days', numeric: true, cell: (row) => days(row.workingDays) },
          { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
        ]}
        rows={rows ?? []}
        rowKey={(row) => row.applicationId}
        emptyText="No leave applied for yet."
      />
    </>
  );
}
