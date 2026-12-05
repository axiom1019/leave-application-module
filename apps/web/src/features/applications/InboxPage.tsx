/*
 * "Inbox": applications waiting for your signature right now, oldest first. Open one to sign it.
 */
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '../../components/layout/AppShell';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { applicationKeys, getInbox } from './applications.api';
import { ApplicationsTable } from './ApplicationsTable';

export function InboxPage() {
  const inbox = useQuery({ queryKey: [...applicationKeys.all, 'inbox'], queryFn: getInbox });
  return (
    <AppShell title="Inbox">
      <p className="text-sm text-muted">
        Applications waiting for your signature. Open one to review and sign it.
      </p>
      <ErrorNote error={inbox.error} />
      {inbox.data && (
        <ApplicationsTable rows={inbox.data} emptyText="Nothing is waiting for you." showApplicant />
      )}
    </AppShell>
  );
}
