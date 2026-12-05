/*
 * "For my action": applications waiting for your signature right now, in the GAS app's words and
 * list. Open one to sign it.
 */
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '../../components/layout/AppShell';
import { Loading } from '../../components/ui/Loading';
import { applicationKeys, getInbox } from './applications.api';
import { AppList } from './AppList';

export function InboxPage() {
  const inbox = useQuery({ queryKey: [...applicationKeys.all, 'inbox'], queryFn: getInbox });
  return (
    <AppShell
      title="For my action"
      description="Applications waiting for your signature. Sign the paper copy, or use E-sign when you are away."
    >
      <div className="card">
        {inbox.data ? (
          <AppList items={inbox.data} empty="Nothing is waiting for you." showApplicant />
        ) : (
          <Loading error={inbox.error} />
        )}
      </div>
    </AppShell>
  );
}
