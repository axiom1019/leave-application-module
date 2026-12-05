/*
 * The preview (or result) table of an import: one line per spreadsheet row, with what happens to it.
 */
import type { ImportRowResult } from '@leave/shared';
import { DataTable } from '../../components/ui/DataTable';

const BADGE = 'inline-block rounded px-2 py-0.5 text-xs font-medium';

function Action({ row, done }: { row: ImportRowResult; done: boolean }) {
  if (row.action === 'ERROR') {
    return <span className={`${BADGE} bg-red-100 text-red-900`}>Skipped</span>;
  }
  if (row.action === 'ADD') {
    return <span className={`${BADGE} bg-green-100 text-green-900`}>{done ? 'Added' : 'Add'}</span>;
  }
  return <span className={`${BADGE} bg-sky-100 text-sky-900`}>{done ? 'Updated' : 'Update'}</span>;
}

export function ImportResults({ rows, done }: { rows: ImportRowResult[]; done: boolean }) {
  return (
    <DataTable
      rows={rows}
      rowKey={(r) => String(r.row)}
      columns={[
        { header: 'Row', cell: (r) => r.row },
        { header: 'Name', cell: (r) => r.name },
        { header: 'Email', cell: (r) => r.email },
        { header: done ? 'Result' : 'Will be', cell: (r) => <Action row={r} done={done} /> },
        {
          header: 'Details',
          cell: (r) =>
            r.problems.length > 0 ? <span className="text-danger">{r.problems.join('; ')}</span> : r.details,
        },
      ]}
    />
  );
}
