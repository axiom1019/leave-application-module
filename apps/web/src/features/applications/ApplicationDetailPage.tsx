/*
 * One application, laid out as the GAS app's application window: what was filed (6.A to 6.D) beside
 * the signatures (part 7), and the buttons for what this person may do now: print, download the PDF,
 * sign, withdraw a signature, cancel, or (HR) record a paper signature, file it and record Central
 * Office. Signing and HR's actions open in a pop-up, as in GAS.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { formatLongDate, SECTION_LABELS } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Loading } from '../../components/ui/Loading';
import { Modal } from '../../components/ui/Modal';
import { adminKeys, getEmployees } from '../admin/admin.api';
import { applicationKeys, getApplication, withdraw } from './applications.api';
import { ApplicationFacts } from './ApplicationFacts';
import { CancelDialog } from './CancelDialog';
import { CentralOfficeForm, decidedHere, FileForm } from './HrActions';
import { PrintButtons } from './PrintButtons';
import { SignForm } from './SignForm';
import { StepsList } from './StepsList';

type Dialog = 'sign' | 'paper' | 'file' | 'office' | null;

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const justFiled = (location.state as { justFiled?: boolean } | null)?.justFiled === true;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: applicationKeys.one(id), queryFn: () => getApplication(id) });
  const app = query.data;
  const people = useQuery({
    queryKey: adminKeys.employees,
    queryFn: getEmployees,
    enabled: app?.can.recordPaper === true,
  });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const takeBack = useMutation({
    mutationFn: () => withdraw(id),
    onSuccess: async (next) => {
      queryClient.setQueryData(applicationKeys.one(id), next);
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      setMessage('Your signature was withdrawn.');
    },
  });
  const done = (text: string) => {
    setDialog(null);
    setMessage(text);
  };

  if (!app) {
    return (
      <AppShell title={`Leave application ${id}`}>
        <Loading error={query.error} />
      </AppShell>
    );
  }
  const current = app.steps.find((step) => step.state === 'CURRENT');
  const sectionName = current ? SECTION_LABELS[current.section] : 'your section';
  const titles: Record<Exclude<Dialog, null>, string> = {
    sign: `Sign ${sectionName}`,
    paper: 'Record a paper signature',
    file: decidedHere(app) ? 'File this application' : 'Forward to Central Office',
    office: 'Central Office decision',
  };

  return (
    <AppShell
      title={`Leave application ${app.applicationId}`}
      description={`${app.applicantName} · filed ${formatLongDate(app.filedOn)}`}
    >
      {justFiled && !message && (
        <div className="notice ok">
          Filed. Print the form, sign it as the applicant, and pass it on for signatures. Signatories who are
          away can sign from this app.
        </div>
      )}
      {message && <div className="notice ok">{message}</div>}
      {app.can.sign && (
        <div className="notice info">This application is waiting for your action on {sectionName}.</div>
      )}
      <ErrorNote error={takeBack.error} />
      <div className="card">
        <div className="card-pad detail-grid">
          <ApplicationFacts app={app} />
          <div>
            <h3 className="mb-1">Signatures</h3>
            <StepsList steps={app.steps} />
          </div>
        </div>
        <div className="card-foot">
          {app.can.cancel && (
            <button
              type="button"
              className="btn danger mr-auto"
              onClick={() => setCancelling(app.applicationId)}
            >
              Cancel application
            </button>
          )}
          {app.can.withdraw && (
            <button
              type="button"
              className="btn"
              onClick={() => takeBack.mutate()}
              disabled={takeBack.isPending}
            >
              Withdraw my signature
            </button>
          )}
          <PrintButtons applicationId={app.applicationId} />
          {app.can.recordPaper && current && (
            <button type="button" className="btn" onClick={() => setDialog('paper')}>
              Record paper signature
            </button>
          )}
          {app.can.sign && current && (
            <button type="button" className="btn primary" onClick={() => setDialog('sign')}>
              Sign {current.section.slice(0, 1)}.{current.section.slice(1)}
            </button>
          )}
          {app.can.file && (
            <button type="button" className="btn primary" onClick={() => setDialog('file')}>
              {decidedHere(app) ? 'File (HR)' : 'Forward to Central Office'}
            </button>
          )}
          {app.can.centralOffice && (
            <button type="button" className="btn primary" onClick={() => setDialog('office')}>
              Record Central Office decision
            </button>
          )}
        </div>
      </div>
      <Modal
        title={dialog ? titles[dialog] : ''}
        description={`${app.applicationId} · ${app.applicantName} · ${app.inclusiveDates}`}
        open={dialog !== null}
        onClose={() => setDialog(null)}
      >
        {dialog === 'sign' && <SignForm app={app} mode="sign" onDone={done} />}
        {dialog === 'paper' && <SignForm app={app} mode="paper" people={people.data ?? []} onDone={done} />}
        {dialog === 'file' && <FileForm app={app} onDone={done} />}
        {dialog === 'office' && <CentralOfficeForm app={app} onDone={done} />}
      </Modal>
      <CancelDialog
        applicationId={cancelling}
        onClose={() => {
          setCancelling(null);
          void queryClient.invalidateQueries({ queryKey: applicationKeys.one(id) });
        }}
      />
    </AppShell>
  );
}
