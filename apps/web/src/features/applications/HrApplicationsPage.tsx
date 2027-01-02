/*
 * "All applications" (HR), as in the GAS app: filter by status and year, search by name, number or
 * division, and open one to record paper signatures, file it or forward it to Central Office.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { APPLICATION_STATUSES, STATUS_LABELS } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Loading } from '../../components/ui/Loading';
import { SearchInput } from '../../components/ui/SearchInput';
import { applicationKeys, listAll } from './applications.api';
import { AppList } from './AppList';

export function HrApplicationsPage() {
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
      `${row.applicationId} ${row.applicantName} ${row.divisionName} ${row.divisionCode}`
        .toLowerCase()
        .includes(query),
  );
  const thisYear = new Date().getFullYear();
  const years = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2];

  return (
    <AppShell
      title="All applications"
      description="Record paper signatures, file signed forms, and search past leave."
    >
      <div className="filters">
        <label className="field">
          <span className="lbl">Status</span>
          <select
            className="input w-auto min-w-40"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {APPLICATION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="lbl">Year filed</span>
          <select
            className="input w-auto min-w-32"
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                Filed in {y}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <SearchInput value={search} onChange={setSearch} placeholder="Name, number or division" />
        </div>
      </div>
      <div className="card">
        {list.data ? (
          <AppList
            items={rows}
            empty="No applications match."
            showApplicant
            emptyAction={
              (status !== '' || search !== '' || year !== '') && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStatus('');
                    setYear('');
                    setSearch('');
                  }}
                >
                  Show all applications
                </Button>
              )
            }
          />
        ) : (
          <Loading error={list.error} />
        )}
      </div>
    </AppShell>
  );
}
