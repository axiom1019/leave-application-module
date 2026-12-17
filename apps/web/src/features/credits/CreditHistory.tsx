/*
 * Transaction details of one person's leave credits: pick a kind of leave and see every amount earned
 * (balance from the leave card, monthly earnings, yearly allowance, COC) and every amount deducted
 * (leave, late/undertime, COC that lapsed), oldest first, with the balance after each. The last balance
 * is the "Available" figure in the credits table. Used on My leave credits and in HR's details.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatLongDate, type CreditTransaction } from '@leave/shared';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { creditKeys, days, getCreditHistory, getMyCreditHistory } from './credits.api';

export function CreditHistory({ employeeId, mine = false }: { employeeId: string; mine?: boolean }) {
  const history = useQuery({
    queryKey: mine ? creditKeys.myHistory : creditKeys.history(employeeId),
    queryFn: mine ? getMyCreditHistory : () => getCreditHistory(employeeId),
  });
  const [picked, setPicked] = useState('');
  const lines = history.data ?? [];
  const shown = lines.find((line) => line.code === picked) ?? lines[0];

  return (
    <section className="flex flex-col gap-3">
      <h2 className="mt-4 text-base font-semibold">Transaction details</h2>
      <ErrorNote error={history.error} />
      {history.isPending && <p className="text-sm text-muted">Loading…</p>}
      {shown && (
        <>
          <nav className="subtabs" aria-label="Kind of leave">
            {lines.map((line) => (
              <button
                key={line.code}
                type="button"
                aria-pressed={line.code === shown.code}
                onClick={() => setPicked(line.code)}
              >
                {line.label}
              </button>
            ))}
          </nav>
          <p className="text-sm text-muted">
            {shown.note} Figures are working days; leave not yet decided already counts against the balance.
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
              { header: 'Earned', numeric: true, cell: (row) => (row.earned > 0 ? days(row.earned) : '') },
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
    </section>
  );
}
