/*
 * Certificates of COC Earned (CSC-DBM JC No. 2, s. 2004, Annex A): one for each month the person earned
 * COC, issued at the end of that month. Each prints (or downloads as a PDF) with the CTO taken from it
 * on the back. Shown on My credits and on HR's page for one person.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { formatLongDate, manilaDate } from '@leave/shared';

/** COC left after the Valid Until date is forfeited, so a lapsed certificate has no hours left. */
const lapsed = (validUntil: string) => manilaDate(Date.now()) > validUntil;
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { printHtml } from '../../lib/print';
import {
  certificatePdfUrl,
  creditKeys,
  getCertificateForm,
  getCertificates,
  getMyCertificates,
} from './credits.api';

function monthName(month: string): string {
  const [year, mon] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, mon - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** `employeeId` for HR's page; leave it out for your own certificates. */
export function CocCertificates({ employeeId, mine }: { employeeId: string; mine?: boolean }) {
  const list = useQuery({
    queryKey: mine ? creditKeys.myCertificates : creditKeys.certificates(employeeId),
    queryFn: () => (mine ? getMyCertificates() : getCertificates(employeeId)),
  });
  const print = useMutation({
    mutationFn: (month: string) => getCertificateForm(employeeId, month),
    onSuccess: (form) => printHtml(form.html),
  });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Certificates of COC Earned</h2>
      <p className="text-sm text-muted">
        One for each month COC was earned, issued at the end of the month. The back lists the CTO taken from
        it.
      </p>
      <ErrorNote error={list.error ?? print.error} />
      <DataTable
        columns={[
          { header: 'Month', cell: (row) => monthName(row.month) },
          { header: 'COC earned (hours)', cell: (row) => row.hours },
          { header: 'Hours left', cell: (row) => (lapsed(row.validUntil) ? 0 : row.remainingHours) },
          { header: 'Valid until', cell: (row) => formatLongDate(row.validUntil) },
          {
            header: 'Status',
            cell: (row) => (lapsed(row.validUntil) ? 'Lapsed' : row.issued ? 'Issued' : 'Month not over yet'),
          },
          {
            header: ' ',
            cell: (row) => (
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => print.mutate(row.month)}
                  disabled={print.isPending}
                >
                  Print
                </button>
                <a href={certificatePdfUrl(employeeId, row.month)} download className="btn">
                  PDF
                </a>
              </div>
            ),
          },
        ]}
        rows={list.data ?? []}
        rowKey={(row) => row.month}
        emptyText="No COC earned yet."
      />
    </section>
  );
}
