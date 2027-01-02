/*
 * "201 files" (the 201 file officer and the administrator): everyone's file at a glance, with what is
 * still missing. Click a person to open theirs. People who left are kept, behind a tick box.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { DivisionTag } from '../../components/ui/DivisionTag';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Loading } from '../../components/ui/Loading';
import { SearchInput } from '../../components/ui/SearchInput';
import { getRecords, recordKeys } from './records.api';

export function RecordsPage() {
  const list = useQuery({ queryKey: recordKeys.list, queryFn: getRecords });
  const [search, setSearch] = useState('');
  const [showFormer, setShowFormer] = useState(false);
  const navigate = useNavigate();
  const wanted = search.trim().toLowerCase();
  const rows = (list.data ?? []).filter(
    (row) =>
      (showFormer || row.isActive) &&
      `${row.employeeName} ${row.divisionName} ${row.divisionCode}`.toLowerCase().includes(wanted),
  );
  return (
    <AppShell
      title="201 files"
      description="Personal details, service record, eligibility and scanned papers of every staff member. Opening someone's file is recorded in the audit log."
    >
      <SearchInput value={search} onChange={setSearch} placeholder="Name or division" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showFormer} onChange={(e) => setShowFormer(e.target.checked)} />
        Show people who left
      </label>
      <ErrorNote error={list.error} />
      {list.isPending && <Loading />}
      {list.data && (
        <DataTable
          rows={rows}
          rowKey={(row) => row.employeeId}
          onRowClick={(row) => navigate(`/hr/records/${row.employeeId}`)}
          emptyText="No one matches."
          emptyAction={
            search !== '' && (
              <Button variant="secondary" onClick={() => setSearch('')}>
                Clear search
              </Button>
            )
          }
          columns={[
            {
              header: 'Employee',
              cell: (row) => (
                <div>
                  <p className="font-medium">
                    {row.employeeName}
                    {!row.isActive && <span className="text-muted"> (inactive)</span>}
                  </p>
                  <p className="text-xs text-muted">{row.position}</p>
                </div>
              ),
            },
            {
              header: 'Division',
              cell: (row) => <DivisionTag code={row.divisionCode} name={row.divisionName} />,
            },
            { header: 'Employment', cell: (row) => (row.employmentType === 'COS' ? 'COS/JO' : 'Regular') },
            {
              header: 'Personal details',
              cell: (row) =>
                row.hasPersonal ? (
                  <span className="tag ok">Started</span>
                ) : (
                  <span className="tag warn">Not yet</span>
                ),
            },
            { header: 'Papers', cell: (row) => row.documentCount, numeric: true },
            {
              header: 'Missing',
              cell: (row) =>
                row.missingCount === 0 ? (
                  <span className="tag ok">Complete</span>
                ) : (
                  <span className="tag warn">{row.missingCount} missing</span>
                ),
            },
          ]}
        />
      )}
    </AppShell>
  );
}
