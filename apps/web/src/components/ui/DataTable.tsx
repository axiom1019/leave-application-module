/*
 * A table for lists (people, holidays, applications) in the GAS app's style: a white bordered card,
 * small grey capital headers. You describe the columns once and pass the rows. On narrow screens the
 * table scrolls sideways inside its card instead of breaking the page layout.
 */
import type { ReactNode } from 'react';

export interface Column<Row> {
  header: string;
  /** What to show in this column for one row. */
  cell: (row: Row) => ReactNode;
  /** Numbers line up on the right. */
  numeric?: boolean;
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
    return <div className="card empty">{emptyText}</div>;
  }
  return (
    <div className="card table-wrap">
      <table className="grid">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className={column.numeric ? 'num' : undefined}>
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
              className={onRowClick ? 'clickable' : undefined}
            >
              {columns.map((column) => (
                <td key={column.header} className={column.numeric ? 'num' : undefined}>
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
