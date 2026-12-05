/*
 * A small coloured label for an application's status ("For signature", "Approved", …), in the GAS
 * app's tones, so the status reads at a glance in lists and on the application page.
 */
import { STATUS_LABELS, type ApplicationStatus } from '@leave/shared';

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`pill ${status}`}>{STATUS_LABELS[status]}</span>;
}
