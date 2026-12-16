/*
 * The preview (or result) table of an import: one line per spreadsheet row, with what happens to it.
 */
import type { ImportRowResult } from '@leave/shared';
import { DataTable } from '../../components/ui/DataTable';

function Action({ row, done }: { row: ImportRowResult; done: boolean }) {
  if (row.action === 'ERROR') {
    return <span className="tag danger">Skipped</span>;
  }
  if (row.action === 'ADD') {
    return <span className="tag ok">{done ? 'Added' : 'Add'}</span>;
  }
  return <span className="tag info">{done ? 'Updated' : 'Update'}</span>;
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
