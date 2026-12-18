/*
 * My credits: what leave you have left, in working days, and your COC (overtime credits for CTO) with
 * the date each one lapses. Leave you filed that is not yet decided shows "on hold".
 */
import { useQuery } from '@tanstack/react-query';
import { formatLongDate } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { useAuth } from '../auth/useAuth';
import { CocCertificates } from './CocCertificates';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { creditKeys, getMyCoc, getMyCredits } from './credits.api';
import { CreditHistory } from './CreditHistory';
import { CreditsLines } from './CreditsLines';
import { overtimeText } from './CocPanel';

export function MyCreditsPage() {
  const credits = useQuery({ queryKey: creditKeys.mine, queryFn: getMyCredits });
  const coc = useQuery({ queryKey: creditKeys.myCoc, queryFn: getMyCoc });
  const { me } = useAuth();

  return (
    <AppShell title="My leave credits">
      <p className="text-sm text-muted">
        Figures are working days. Leave you filed that is not yet decided is on hold and already counts
        against what is available.
      </p>
      <ErrorNote error={credits.error ?? coc.error} />
      {credits.data && <CreditsLines credits={credits.data} />}
      {me && <CreditHistory employeeId={me.employee.employeeId} mine />}

      <h2 className="mt-4 text-base font-semibold">My COC (for CTO)</h2>
      <DataTable
        columns={[
          { header: 'Date', cell: (row) => formatLongDate(row.earnedOn) },
          { header: 'Kind', cell: (row) => (row.kind === 'EARNED' ? 'Earned' : 'Deducted by HR') },
          { header: 'Hours', cell: (row) => row.hours },
          { header: 'Overtime', cell: (row) => overtimeText(row) },
          { header: 'Hours left', cell: (row) => (row.kind === 'EARNED' ? row.remainingHours : '') },
          {
            header: 'Lapses on',
            cell: (row) => (row.expiresOn === '' ? '' : formatLongDate(row.expiresOn)),
          },
          { header: 'Reference', cell: (row) => row.reference },
        ]}
        rows={coc.data ?? []}
        rowKey={(row) => row.entryId}
        emptyText="No COC recorded yet. HR records approved overtime here."
      />
      {me && <CocCertificates employeeId={me.employee.employeeId} mine />}
    </AppShell>
  );
}
