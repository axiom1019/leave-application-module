/*
 * "All applications" (HR), as in the GAS app: filter by status and year, search by name, number or
 * division, and open one to record paper signatures, file it or forward it to Central Office.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { APPLICATION_STATUSES, STATUS_LABELS } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Loading } from '../../components/ui/Loading';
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
        <select
          className="input w-auto min-w-40"
          aria-label="Status"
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
        <select
          className="input w-auto min-w-32"
          aria-label="Year filed"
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
        <input
          type="search"
          className="input min-w-48 flex-1"
          placeholder="Name, number or division"
          aria-label="Search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <div className="card">
        {list.data ? (
          <AppList items={rows} empty="No applications match." showApplicant />
        ) : (
          <Loading error={list.error} />
        )}
      </div>
    </AppShell>
  );
}
