/*
 * A simple table for lists (employees, holidays, applications). You describe the columns once and
 * pass the rows. On narrow screens the table scrolls sideways inside its box instead of breaking
 * the page layout.
 */
import type { ReactNode } from 'react';

export interface Column<Row> {
  header: string;
  /** What to show in this column for one row. */
  cell: (row: Row) => ReactNode;
}

interface DataTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[];
  /** A unique key for each row, e.g. its id. */
  rowKey: (row: Row) => string;
  emptyText?: string;
  onRowClick?: (row: Row) => void;
}

export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  emptyText = 'Nothing here yet.',
  onRowClick,
}: DataTableProps<Row>) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-line bg-white p-4 text-sm text-muted">{emptyText}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-line bg-white">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-muted">
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className="px-3 py-2 font-medium">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`border-t border-line ${onRowClick ? 'cursor-pointer hover:bg-slate-50' : ''}`}
            >
              {columns.map((column) => (
                <td key={column.header} className="px-3 py-2">
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
