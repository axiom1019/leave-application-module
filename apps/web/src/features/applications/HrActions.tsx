/*
 * HR's pop-up forms on one application, as in the GAS app: file the fully signed form (or forward the
 * Regional Director's own leave to Central Office), and record what Central Office decided. Recording
 * a paper signature uses SignForm in "paper" mode.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ApplicationDetail } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { RadioGroup } from '../../components/ui/RadioGroup';
import { TextField } from '../../components/ui/TextField';
import { applicationKeys, centralOffice, fileByHr } from './applications.api';

type Done = (message: string) => void;

function useApplicationAction(
  app: ApplicationDetail,
  run: () => Promise<ApplicationDetail>,
  onDone: (next: ApplicationDetail) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (next) => {
      queryClient.setQueryData(applicationKeys.one(app.applicationId), next);
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      onDone(next);
    },
  });
}

/** True when the application has a 7.C step here; otherwise HR forwards it to Central Office. */
export const decidedHere = (app: ApplicationDetail) => app.steps.some((step) => step.section === '7C');

export function FileForm({ app, onDone }: { app: ApplicationDetail; onDone: Done }) {
  const [remarks, setRemarks] = useState('');
  const file = useApplicationAction(
    app,
    () => fileByHr(app.applicationId, remarks),
    (next) =>
      onDone(
        next.status === 'FORWARDED'
          ? 'Marked as forwarded to Central Office.'
          : `Filed as ${next.statusLabel.toLowerCase()}.`,
      ),
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        {decidedHere(app)
          ? 'All signatories have acted. File the signed form; the final status follows the 7.C decision.'
          : 'The Regional Director’s own leave goes to DHSUD Central Office for approval. Mark it as forwarded.'}
      </p>
      <TextField label="Remarks (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      <ErrorNote error={file.error} />
      <div className="actions justify-end">
        <Button onClick={() => file.mutate()} disabled={file.isPending}>
          {file.isPending ? 'Saving…' : decidedHere(app) ? 'File application' : 'Forward to Central Office'}
        </Button>
      </div>
    </div>
  );
}

export function CentralOfficeForm({ app, onDone }: { app: ApplicationDetail; onDone: Done }) {
  const [remarks, setRemarks] = useState('');
  const [decision, setDecision] = useState<'APPROVED' | 'DISAPPROVED'>('APPROVED');
  const office = useApplicationAction(
    app,
    () => centralOffice(app.applicationId, decision, remarks),
    () => onDone('Central Office decision recorded.'),
  );
  return (
    <div className="flex flex-col gap-4">
      <RadioGroup
        label="Central Office"
        value={decision}
        options={[
          { value: 'APPROVED', label: 'Approved' },
          { value: 'DISAPPROVED', label: 'Disapproved' },
        ]}
        onChange={(value) => setDecision(value as 'APPROVED' | 'DISAPPROVED')}
      />
      <TextField
        label="Remarks (optional)"
        hint="For example the Central Office reference number."
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />
      <ErrorNote error={office.error} />
      <div className="actions justify-end">
        <Button onClick={() => office.mutate()} disabled={office.isPending}>
          {office.isPending ? 'Saving…' : 'Record decision'}
        </Button>
      </div>
    </div>
  );
}
