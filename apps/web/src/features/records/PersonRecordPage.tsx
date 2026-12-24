/*
 * One person's 201 file, for the 201 file officer and the administrator. Opening it is written in the
 * audit log.
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Loading } from '../../components/ui/Loading';
import { getRecord, recordKeys } from './records.api';
import { RecordView } from './RecordView';

export function PersonRecordPage() {
  const { id = '' } = useParams();
  const record = useQuery({ queryKey: recordKeys.one(id), queryFn: () => getRecord(id) });
  return (
    <AppShell title={record.data ? `201 file: ${record.data.employeeName}` : '201 file'}>
      <Link to="/hr/records" className="text-sm text-brand hover:underline">
        ← All 201 files
      </Link>
      <ErrorNote error={record.error} />
      {record.isPending && <Loading />}
      {record.data && (
        <>
          <p className="text-sm text-muted">
            {[
              record.data.position,
              record.data.divisionName,
              record.data.employmentType === 'COS' ? 'Contract of service' : 'Regular',
            ]
              .filter((part) => part !== '')
              .join(' · ')}
          </p>
          {/* key: going to another person must not carry over half-typed details. */}
          <RecordView key={id} who={id} record={record.data} canEditPersonal canManage />
        </>
      )}
    </AppShell>
  );
}
