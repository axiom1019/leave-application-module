/*
 * Leave credits (HR, administrator, Supervising AO): what every active staff member has left, in
 * working days. Click a person to see the details and, for HR, to enter the leave card balance, COC and
 * late/undertime. Regular staff first, then contract of service (COS) staff.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatLongDate, type CreditsDto } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { SearchInput } from '../../components/ui/SearchInput';
import { creditKeys, days, getCredits } from './credits.api';
import { DivisionTag } from '../../components/ui/DivisionTag';

function available(credits: CreditsDto, code: string) {
  const line = credits.lines.find((entry) => entry.code === code);
  if (line === undefined) {
    return '';
  }
  return <span className={line.available <= 0 ? 'text-danger' : ''}>{days(line.available)}</span>;
}

const person: Column<CreditsDto> = {
  header: 'Employee',
  cell: (row) => (
    <div>
      <p className="font-medium">{row.employeeName}</p>
      <p className="text-xs text-muted">
        <DivisionTag code={row.divisionCode} name={row.divisionName} />
      </p>
    </div>
  ),
};

const REGULAR_COLUMNS: Column<CreditsDto>[] = [
  person,
  { header: 'Vacation', cell: (row) => (row.asOf === '' ? '—' : available(row, 'VL')) },
  { header: 'Sick', cell: (row) => (row.asOf === '' ? '—' : available(row, 'SL')) },
  { header: 'Forced', cell: (row) => available(row, 'FL'), numeric: true },
  { header: 'Special privilege', cell: (row) => available(row, 'SPL'), numeric: true },
  { header: 'Wellness', cell: (row) => available(row, 'WELLNESS'), numeric: true },
  { header: 'CTO', cell: (row) => available(row, 'CTO'), numeric: true },
  {
    header: 'Leave card as of',
    cell: (row) =>
      row.asOf === '' ? <span className="pill PENDING">Not entered</span> : formatLongDate(row.asOf),
  },
];

const COS_COLUMNS: Column<CreditsDto>[] = [
  person,
  { header: 'Wellness', cell: (row) => available(row, 'WELLNESS'), numeric: true },
  { header: 'CTO', cell: (row) => available(row, 'CTO'), numeric: true },
];

export function CreditsPage() {
  const list = useQuery({ queryKey: creditKeys.list, queryFn: getCredits });
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const wanted = search.trim().toLowerCase();
  const rows = (list.data ?? []).filter((row) =>
    `${row.employeeName} ${row.divisionName} ${row.divisionCode}`.toLowerCase().includes(wanted),
  );
  const open = (row: CreditsDto) => navigate(`/hr/credits/${row.employeeId}`);

  return (
    <AppShell
      title="Leave credits"
      description="Available leave for every staff member, in working days. Enter each regular employee's balance from the leave card once; the app adds 1.25 days of VL and SL a month and deducts approved leave. Record approved COCs (overtime) for anyone, regular or COS, to give them CTO."
    >
      <SearchInput value={search} onChange={setSearch} placeholder="Name or division" />
      <ErrorNote error={list.error} />
      {list.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <>
          <h2 className="text-base font-semibold">Regular staff</h2>
          <DataTable
            columns={REGULAR_COLUMNS}
            rows={rows.filter((row) => row.employmentType !== 'COS')}
            rowKey={(row) => row.employeeId}
            onRowClick={open}
            emptyText="No one matches."
            emptyAction={
              search !== '' && (
                <Button variant="secondary" onClick={() => setSearch('')}>
                  Clear search
                </Button>
              )
            }
          />
          <h2 className="text-base font-semibold">Contract of service (COS)</h2>
          <DataTable
            columns={COS_COLUMNS}
            rows={rows.filter((row) => row.employmentType === 'COS')}
            rowKey={(row) => row.employeeId}
            onRowClick={open}
            emptyText="No one matches."
            emptyAction={
              search !== '' && (
                <Button variant="secondary" onClick={() => setSearch('')}>
                  Clear search
                </Button>
              )
            }
          />
        </>
      )}
    </AppShell>
  );
}
