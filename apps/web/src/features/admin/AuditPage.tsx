/*
 * Audit log (HR, admin): the newest 200 entries, who did what and when, ported from the GAS app's
 * Setup → "Audit log" tab. Read only. The Record column shows application numbers, as in GAS.
 */
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { adminKeys, getAudit } from './admin.api';

export function AuditPage() {
  const audit = useQuery({ queryKey: adminKeys.audit, queryFn: () => getAudit(200) });
  const rows = (audit.data ?? []).map((entry, index) => ({ ...entry, key: String(index) }));
  return (
    <AppShell title="Audit log">
      <p className="text-sm text-muted">The latest 200 actions, newest first. Entries can't be changed.</p>
      <ErrorNote error={audit.error} />
      {audit.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <DataTable
          columns={[
            { header: 'When (PHT)', cell: (row) => <span className="whitespace-nowrap">{row.at}</span> },
            { header: 'Who', cell: (row) => row.actor },
            { header: 'Action', cell: (row) => row.action },
            { header: 'Record', cell: (row) => (row.entityId.startsWith('LA-') ? row.entityId : '') },
          ]}
          rows={rows}
          rowKey={(row) => row.key}
          emptyText="Nothing logged yet."
        />
      )}
    </AppShell>
  );
}
