/*
 * One person's credits table: each kind of leave with what was earned, used, is on hold and is left,
 * in working days, with a note on how it was worked out. Used on My credits and in HR's details.
 */
import type { CreditsDto } from '@leave/shared';
import { DataTable } from '../../components/ui/DataTable';
import { days } from './credits.api';

export function CreditsLines({ credits }: { credits: CreditsDto }) {
  return (
    <DataTable
      columns={[
        {
          header: 'Leave',
          cell: (line) => (
            <div className="min-w-48">
              <p className="font-medium">{line.label}</p>
              <p className="text-xs text-muted">{line.note}</p>
            </div>
          ),
        },
        { header: 'Earned', cell: (line) => days(line.earned) },
        { header: 'Used', cell: (line) => days(line.used) },
        { header: 'On hold', cell: (line) => days(line.onHold) },
        {
          header: 'Available',
          cell: (line) => (
            <span className={`font-semibold ${line.available <= 0 ? 'text-danger' : ''}`}>
              {days(line.available)}
            </span>
          ),
        },
      ]}
      rows={credits.lines}
      rowKey={(line) => line.code}
    />
  );
}
