/*
 * "My 201 file": everyone sees their own file and can download their papers. They fill in their own
 * personal details when Settings let staff edit their profile; HR keeps the rest.
 */
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '../../components/layout/AppShell';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Loading } from '../../components/ui/Loading';
import { adminKeys, getBootstrap } from '../admin/admin.api';
import { getRecord, recordKeys } from './records.api';
import { RecordView } from './RecordView';

export function MyRecordPage() {
  const record = useQuery({ queryKey: recordKeys.one('me'), queryFn: () => getRecord('me') });
  const bootstrap = useQuery({ queryKey: adminKeys.bootstrap, queryFn: getBootstrap });
  const canEditPersonal = bootstrap.data?.settings.profileSelfEdit ?? false;
  return (
    <AppShell
      title="My 201 file"
      description="Your personnel record. Only you, the 201 file officer and the system administrator can open it."
    >
      <ErrorNote error={record.error} />
      {record.isPending && <Loading />}
      {record.data && (
        <RecordView who="me" record={record.data} canEditPersonal={canEditPersonal} canManage={false} />
      )}
    </AppShell>
  );
}
