/*
 * A small coloured label for an application's status ("For signature", "Approved", …), so the
 * status reads at a glance in lists and on the application page.
 */
import { STATUS_LABELS, type ApplicationStatus } from '@leave/shared';

const COLOURS: Record<ApplicationStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-900',
  FOR_FILING: 'bg-sky-100 text-sky-900',
  FORWARDED: 'bg-violet-100 text-violet-900',
  APPROVED: 'bg-green-100 text-green-900',
  DISAPPROVED: 'bg-red-100 text-red-900',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${COLOURS[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
