/*
 * The body of a 201 file, in four tabs. Used by My 201 file (looking, plus your own details) and by the
 * officer's page (changing everything).
 */
import { useState } from 'react';
import type { RecordDto } from '@leave/shared';
import { DocumentsPanel } from './DocumentsPanel';
import { EligibilityPanel } from './EligibilityPanel';
import { PersonalForm } from './PersonalForm';
import { ServicePanel } from './ServicePanel';

const TABS = [
  ['personal', 'Personal details'],
  ['service', 'Service record'],
  ['eligibility', 'Eligibility'],
  ['documents', 'Papers'],
] as const;

export function RecordView({
  who,
  record,
  canEditPersonal,
  canManage,
}: {
  who: string;
  record: RecordDto;
  canEditPersonal: boolean;
  canManage: boolean;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('personal');
  return (
    <>
      <div className="subtabs" role="group" aria-label="Parts of the 201 file">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {/* Hidden, not removed, so changing tabs keeps details that are typed but not saved. */}
      <div hidden={tab !== 'personal'}>
        <PersonalForm who={who} saved={record.personal} canEdit={canEditPersonal} />
      </div>
      {tab === 'service' && <ServicePanel who={who} entries={record.service} canManage={canManage} />}
      {tab === 'eligibility' && (
        <EligibilityPanel who={who} items={record.eligibilities} canManage={canManage} />
      )}
      {tab === 'documents' && <DocumentsPanel who={who} record={record} canManage={canManage} />}
    </>
  );
}
