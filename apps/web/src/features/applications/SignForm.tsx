/*
 * Signing the current step. A signatory signs for themselves ("sign": on paper, or e-signed when that
 * is switched on); HR records a signature that is already on the paper form ("paper", choosing who
 * signed). The choices follow the section: 7.A certifies credits, 7.B recommends, 7.C decides.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ApplicationDetail, CreditsCert, EmployeeDto, SignInput } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { RadioGroup } from '../../components/ui/RadioGroup';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { applicationKeys, recordPaper, sign } from './applications.api';

type Decision = SignInput['decision'];

const DECISIONS: Record<string, { value: Decision; label: string }[]> = {
  '7A': [{ value: 'CERTIFIED', label: 'Certify leave credits' }],
  '7B': [
    { value: 'FOR_APPROVAL', label: 'For approval' },
    { value: 'FOR_DISAPPROVAL', label: 'For disapproval' },
  ],
  '7C': [
    { value: 'APPROVED', label: 'Approve' },
    { value: 'DISAPPROVED', label: 'Disapprove' },
  ],
};

const CREDIT_FIELDS: [keyof CreditsCert, string][] = [
  ['vlEarned', 'VL total earned'],
  ['vlLess', 'VL less this application'],
  ['vlBalance', 'VL balance'],
  ['slEarned', 'SL total earned'],
  ['slLess', 'SL less this application'],
  ['slBalance', 'SL balance'],
];

interface Props {
  app: ApplicationDetail;
  mode: 'sign' | 'paper';
  /** For "paper": who may be named as the signer. */
  people?: EmployeeDto[];
  /** Called with a short message once the signature is saved (closes the pop-up). */
  onDone?: (message: string) => void;
}

export function SignForm({ app, mode, people = [], onDone }: Props) {
  const queryClient = useQueryClient();
  const step = app.steps.find((candidate) => candidate.state === 'CURRENT');
  const section = step?.section ?? '7A';
  const choices = DECISIONS[section] ?? [];
  const [decision, setDecision] = useState<Decision>(choices[0]?.value ?? 'CERTIFIED');
  const [reason, setReason] = useState('');
  // When leave credits are tracked in the app, 7.A starts filled in with them (the signer may correct them).
  const [credits, setCredits] = useState<CreditsCert>(app.creditsPrefill ?? {});
  const [days, setDays] = useState({ daysWithPay: '', daysWithoutPay: '', othersSpecify: '' });
  const [esign, setEsign] = useState(false);
  const [signer, setSigner] = useState('');

  const mutation = useMutation({
    mutationFn: () => {
      const input = {
        version: app.version,
        decision,
        reason: reason || undefined,
        credits: section === '7A' ? credits : undefined,
        ...(section === '7C' ? days : {}),
      };
      if (mode === 'paper') {
        return recordPaper(app.applicationId, { ...input, signerEmployeeId: signer || undefined });
      }
      return sign(app.applicationId, { ...input, method: esign ? 'ESIGN' : 'PAPER' });
    },
    onSuccess: async (next) => {
      queryClient.setQueryData(applicationKeys.one(app.applicationId), next);
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      onDone?.(mode === 'paper' ? 'Paper signature recorded.' : 'Signed.');
    },
  });

  if (step === undefined) {
    return null;
  }
  const against = decision === 'FOR_DISAPPROVAL' || decision === 'DISAPPROVED';
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      {mode === 'paper' && (
        <SelectField
          label="Who signed the paper form?"
          placeholder={step.assignee.includes(' or ') ? 'Choose' : 'The person assigned to this step'}
          options={people
            .filter((p) => p.isActive && p.employeeId !== app.applicantId)
            .map((p) => ({ value: p.employeeId, label: p.fullName }))}
          value={signer}
          onChange={(event) => setSigner(event.target.value)}
        />
      )}
      <RadioGroup
        label="Decision"
        value={decision}
        options={choices}
        onChange={(value) => setDecision(value as Decision)}
      />
      {against && (
        <TextField
          label={esign ? 'Reason' : 'Reason (as written on the form)'}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required={esign}
        />
      )}
      {section === '7A' && app.creditsPrefill !== null && (
        <p className="notice info">
          Filled in from the leave credits kept in the app. Check them against the leave card before
          certifying.
        </p>
      )}
      {section === '7A' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label="Credits as of"
            type="date"
            value={credits.asOf ?? ''}
            onChange={(e) => setCredits({ ...credits, asOf: e.target.value })}
          />
          {CREDIT_FIELDS.map(([key, label]) => (
            <TextField
              key={key}
              label={label}
              value={credits[key] ?? ''}
              onChange={(e) => setCredits({ ...credits, [key]: e.target.value })}
            />
          ))}
        </div>
      )}
      {section === '7C' && decision === 'APPROVED' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label="Days with pay"
            value={days.daysWithPay}
            onChange={(e) => setDays({ ...days, daysWithPay: e.target.value })}
          />
          <TextField
            label="Days without pay"
            value={days.daysWithoutPay}
            onChange={(e) => setDays({ ...days, daysWithoutPay: e.target.value })}
          />
          <TextField
            label="Others (specify)"
            value={days.othersSpecify}
            onChange={(e) => setDays({ ...days, othersSpecify: e.target.value })}
          />
        </div>
      )}
      {mode === 'sign' && app.can.esign && (
        <label className="choice">
          <input type="checkbox" checked={esign} onChange={(e) => setEsign(e.target.checked)} />
          <span>
            Sign with my e-signature
            <small>
              Use this when you are away from the office. Your saved signature prints on the form.
            </small>
          </span>
        </label>
      )}
      <ErrorNote error={mutation.error} />
      <div className="actions justify-end">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : mode === 'paper' ? 'Record paper signature' : 'Sign'}
        </Button>
      </div>
    </form>
  );
}
