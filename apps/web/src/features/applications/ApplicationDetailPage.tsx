/*
 * One application: items 1–6 as filed, the signing steps (part 7), and what you may do now: sign,
 * withdraw your signature, cancel, print the form or download its PDF, or (HR) record paper signatures,
 * file it and record Central Office.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  LOCATION_CHOICES,
  OTHER_PURPOSE_CHOICES,
  SICK_CHOICES,
  STUDY_CHOICES,
  formatLongDate,
  type ApplicationDetail,
} from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { applicationKeys, getApplication, withdraw } from './applications.api';
import { CancelDialog } from './CancelDialog';
import { HrActions } from './HrActions';
import { PrintButtons } from './PrintButtons';
import { SignForm } from './SignForm';
import { StepsList } from './StepsList';

function detailLines(app: ApplicationDetail): string[] {
  const d = app.details;
  const lines: string[] = [];
  if (d.location) {
    lines.push(`${LOCATION_CHOICES[d.location]}${d.locationText ? `: ${d.locationText}` : ''}`);
  }
  if (d.sick) {
    lines.push(SICK_CHOICES[d.sick]);
  }
  if (d.illness) {
    lines.push(`Illness: ${d.illness}`);
  }
  if (d.study) {
    lines.push(STUDY_CHOICES[d.study]);
  }
  if (d.otherPurpose) {
    lines.push(OTHER_PURPOSE_CHOICES[d.otherPurpose]);
  }
  if (d.purpose) {
    lines.push(`Purpose: ${d.purpose}`);
  }
  if (d.hours) {
    lines.push(`${d.hours} hours of CTO`);
  }
  if (d.halfDays && d.halfDays.length > 0) {
    lines.push(`Half days: ${d.halfDays.map(formatLongDate).join(', ')}`);
  }
  return lines;
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted uppercase">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: applicationKeys.one(id), queryFn: () => getApplication(id) });
  const [cancelling, setCancelling] = useState<string | null>(null);
  const takeBack = useMutation({
    mutationFn: () => withdraw(id),
    onSuccess: async (next) => {
      queryClient.setQueryData(applicationKeys.one(id), next);
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    },
  });

  const app = query.data;
  return (
    <AppShell title={`Application ${id}`}>
      <ErrorNote error={query.error} />
      {app && (
        <>
          <section className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={app.status} />
              {app.waitingFor && <span className="text-sm text-muted">Waiting for {app.waitingFor}</span>}
            </div>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Item label="1. Office">{app.office}</Item>
              <Item label="2. Name">{app.applicantName}</Item>
              <Item label="3. Date of filing">{formatLongDate(app.filedOn)}</Item>
              <Item label="4. Position">{app.position}</Item>
              <Item label="5. Salary">{app.salary || '—'}</Item>
              <Item label="6.A Type of leave">{app.leaveTypeLabel}</Item>
              <Item label="6.B Details">{detailLines(app).join('; ') || '—'}</Item>
              <Item label="6.C Inclusive dates">
                {app.inclusiveDates} ({app.workingDays} working day{app.workingDays === 1 ? '' : 's'})
              </Item>
              <Item label="6.D Commutation">
                {app.commutation === 'REQUESTED' ? 'Requested' : 'Not requested'}
              </Item>
            </dl>
            {app.hrRemarks && <p className="text-sm">HR remarks: {app.hrRemarks}</p>}
            {app.cancelReason && <p className="text-sm">Cancelled: {app.cancelReason}</p>}
            <PrintButtons applicationId={app.applicationId} />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">7. Signatures</h2>
            <StepsList steps={app.steps} />
          </section>

          {app.can.sign && (
            <section className="rounded-lg border border-brand bg-white p-4">
              <h2 className="mb-3 text-lg font-semibold">Your signature</h2>
              <SignForm app={app} mode="sign" />
            </section>
          )}

          {(app.can.withdraw || app.can.cancel) && (
            <section className="flex flex-wrap gap-3">
              {app.can.withdraw && (
                <Button variant="secondary" onClick={() => takeBack.mutate()} disabled={takeBack.isPending}>
                  Withdraw my signature
                </Button>
              )}
              {app.can.cancel && (
                <Button variant="danger" onClick={() => setCancelling(app.applicationId)}>
                  Cancel application
                </Button>
              )}
            </section>
          )}
          <ErrorNote error={takeBack.error} />

          <HrActions app={app} />
          <CancelDialog
            applicationId={cancelling}
            onClose={() => {
              setCancelling(null);
              void queryClient.invalidateQueries({ queryKey: applicationKeys.one(id) });
            }}
          />
        </>
      )}
    </AppShell>
  );
}
