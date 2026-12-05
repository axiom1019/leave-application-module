/*
 * "My applications": everything you filed, newest first, with Cancel on those nobody has signed yet.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { applicationKeys, getMine } from './applications.api';
import { ApplicationsTable } from './ApplicationsTable';
import { CancelDialog } from './CancelDialog';

export function MyApplicationsPage() {
  const mine = useQuery({ queryKey: [...applicationKeys.all, 'mine'], queryFn: getMine });
  const [cancelling, setCancelling] = useState<string | null>(null);
  return (
    <AppShell title="My applications">
      <ErrorNote error={mine.error} />
      {mine.data && (
        <ApplicationsTable
          rows={mine.data}
          emptyText="You have not filed any leave yet."
          extra={{
            header: '',
            cell: (row) =>
              row.status === 'PENDING' ? (
                <Button
                  variant="secondary"
                  onClick={(event) => {
                    event.stopPropagation();
                    setCancelling(row.applicationId);
                  }}
                >
                  Cancel
                </Button>
              ) : null,
          }}
        />
      )}
      <CancelDialog applicationId={cancelling} onClose={() => setCancelling(null)} />
    </AppShell>
  );
}
