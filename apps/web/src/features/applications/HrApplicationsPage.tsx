/*
 * HR's list of every application, with filters (status, year, search). Signed applications show
 * "File", and forwarded ones "Central Office", which open the application to do it.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { APPLICATION_STATUSES, STATUS_LABELS } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { SearchInput } from '../../components/ui/SearchInput';
import { SelectField } from '../../components/ui/SelectField';
import { applicationKeys, listAll } from './applications.api';
import { ApplicationsTable } from './ApplicationsTable';

export function HrApplicationsPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [search, setSearch] = useState('');
  const list = useQuery({
    queryKey: [...applicationKeys.all, 'hr', status, year],
    queryFn: () => listAll({ status, year }),
  });
  const query = search.trim().toLowerCase();
  const rows = (list.data ?? []).filter(
    (row) =>
      query === '' ||
      `${row.applicationId} ${row.applicantName} ${row.divisionName}`.toLowerCase().includes(query),
  );
  const thisYear = new Date().getFullYear();
  const years = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => ({
    value: String(y),
    label: String(y),
  }));

  return (
    <AppShell title="All applications">
      <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
        <SelectField
          label="Status"
          placeholder="Any status"
          options={APPLICATION_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        />
        <SelectField
          label="Year filed"
          placeholder="Any year"
          options={years}
          value={year}
          onChange={(event) => setYear(event.target.value)}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Number, name or division" />
      </div>
      <ErrorNote error={list.error} />
      {list.data && (
        <ApplicationsTable
          rows={rows}
          emptyText="No applications match."
          showApplicant
          extra={{
            header: '',
            cell: (row) => {
              const label =
                row.status === 'FOR_FILING' ? 'File' : row.status === 'FORWARDED' ? 'Central Office' : '';
              if (label === '') {
                return null;
              }
              return (
                <Button
                  variant="secondary"
                  onClick={(event) => {
                    event.stopPropagation();
                    navigate(`/applications/${row.applicationId}#hr-actions`);
                  }}
                >
                  {label}
                </Button>
              );
            },
          }}
        />
      )}
    </AppShell>
  );
}
