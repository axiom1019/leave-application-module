/*
 * A table for lists (people, holidays, applications) in the GAS app's style: a white bordered card,
 * small grey capital headers. You describe the columns once and pass the rows. On phones each row
 * becomes a small stacked block, every value under its column name, so nothing is cut off at the side.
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
  /** The button that adds the first row, shown under emptyText. Leave out for people who cannot add. */
  emptyAction?: ReactNode;
  onRowClick?: (row: Row) => void;
  /** false keeps a real table on phones (it scrolls sideways), for many short columns like the DTR. */
  stack?: boolean;
}

export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  emptyText = 'Nothing to show yet.',
  emptyAction,
  onRowClick,
  stack = true,
}: DataTableProps<Row>) {
  if (rows.length === 0) {
    return (
      <div className="card empty">
        {emptyText}
        {emptyAction && <div className="empty-action">{emptyAction}</div>}
      </div>
    );
  }
  return (
    <div className="card table-wrap">
      <table className={stack ? 'grid stack' : 'grid'}>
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
                <td
                  key={column.header}
                  className={column.numeric ? 'num' : undefined}
                  data-label={column.header || undefined}
                >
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
