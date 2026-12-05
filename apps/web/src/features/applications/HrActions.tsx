/*
 * HR's actions on one application: record a hand signature already on the paper form, file the fully
 * signed form, and record Central Office's decision on the Regional Director's own leave.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ApplicationDetail } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { RadioGroup } from '../../components/ui/RadioGroup';
import { TextField } from '../../components/ui/TextField';
import { adminKeys, getEmployees } from '../admin/admin.api';
import { applicationKeys, centralOffice, fileByHr } from './applications.api';
import { SignForm } from './SignForm';

function useApplicationAction(app: ApplicationDetail, run: () => Promise<ApplicationDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (next) => {
      queryClient.setQueryData(applicationKeys.one(app.applicationId), next);
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    },
  });
}

export function HrActions({ app }: { app: ApplicationDetail }) {
  const people = useQuery({
    queryKey: adminKeys.employees,
    queryFn: getEmployees,
    enabled: app.can.recordPaper,
  });
  const [remarks, setRemarks] = useState('');
  const [decision, setDecision] = useState<'APPROVED' | 'DISAPPROVED'>('APPROVED');
  const file = useApplicationAction(app, () => fileByHr(app.applicationId, remarks));
  const office = useApplicationAction(app, () => centralOffice(app.applicationId, decision, remarks));

  if (!app.can.recordPaper && !app.can.file && !app.can.centralOffice) {
    return null;
  }
  return (
    <section id="hr-actions" className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">HR</h2>
      {app.can.recordPaper && (
        <div>
          <p className="mb-2 text-sm text-muted">
            Record a signature that is already on the paper form. It counts as that person's signature.
          </p>
          <SignForm app={app} mode="paper" people={people.data ?? []} />
        </div>
      )}
      {app.can.file && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            All signatories have acted. File the signed form; the final status follows the 7.C decision
            {app.steps.some((step) => step.section === '7C') ? '' : ' (this one goes to Central Office)'}.
          </p>
          <TextField
            label="HR remarks (optional)"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
          <ErrorNote error={file.error} />
          <div>
            <Button onClick={() => file.mutate()} disabled={file.isPending}>
              {file.isPending ? 'Filing…' : 'File application'}
            </Button>
          </div>
        </div>
      )}
      {app.can.centralOffice && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">Record what DHSUD Central Office decided on this forwarded leave.</p>
          <RadioGroup
            label="Central Office decision"
            value={decision}
            options={[
              { value: 'APPROVED', label: 'Approved' },
              { value: 'DISAPPROVED', label: 'Disapproved' },
            ]}
            onChange={(value) => setDecision(value as 'APPROVED' | 'DISAPPROVED')}
          />
          <TextField
            label="Remarks (optional)"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
          <ErrorNote error={office.error} />
          <div>
            <Button onClick={() => office.mutate()} disabled={office.isPending}>
              {office.isPending ? 'Saving…' : 'Record decision'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
