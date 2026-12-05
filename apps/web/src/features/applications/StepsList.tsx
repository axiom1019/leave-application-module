/*
 * Part 7 of the form as a list of signing steps: who signs each one, whether it is done, waiting or
 * current, and what each signer decided (with 7.A credits and 7.C days, when given).
 */
import type { StepDto } from '@leave/shared';

const STATE_TEXT: Record<StepDto['state'], string> = {
  DONE: 'Signed',
  CURRENT: 'Waiting for this signature',
  WAITING: 'Not yet',
  SKIPPED: 'Not needed',
};

const DECISION_TEXT: Record<string, string> = {
  CERTIFIED: 'Certified the leave credits',
  FOR_APPROVAL: 'Recommended for approval',
  FOR_DISAPPROVAL: 'Recommended for disapproval',
  APPROVED: 'Approved',
  DISAPPROVED: 'Disapproved',
};

export function StepsList({ steps }: { steps: StepDto[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((step) => {
        const sig = step.signature;
        return (
          <li
            key={step.index}
            className={`rounded-md border p-3 text-sm ${step.state === 'CURRENT' ? 'border-brand bg-blue-50' : 'border-line bg-white'}`}
          >
            <p className="font-medium">{step.label}</p>
            <p className="text-muted">{STATE_TEXT[step.state]}</p>
            {sig === null ? (
              step.assignee && <p className="mt-1">{step.assignee}</p>
            ) : (
              <div className="mt-1 flex flex-col gap-0.5">
                <p>
                  {DECISION_TEXT[sig.decision] ?? sig.decision} by <strong>{sig.signerName}</strong> (
                  {sig.signerTitle}), {sig.signedAt},{' '}
                  {sig.method === 'ESIGN' ? 'e-signed' : 'signed on paper'}
                  {sig.recordedByName ? `, recorded by ${sig.recordedByName}` : ''}
                </p>
                {sig.reason && <p>Reason: {sig.reason}</p>}
                {sig.credits && (
                  <p className="text-muted">
                    Credits as of {sig.credits.asOf || '—'}: VL {sig.credits.vlEarned || '—'} less{' '}
                    {sig.credits.vlLess || '—'} = {sig.credits.vlBalance || '—'}; SL{' '}
                    {sig.credits.slEarned || '—'} less {sig.credits.slLess || '—'} ={' '}
                    {sig.credits.slBalance || '—'}
                  </p>
                )}
                {(sig.daysWithPay || sig.daysWithoutPay || sig.othersSpecify) && (
                  <p className="text-muted">
                    {sig.daysWithPay && `${sig.daysWithPay} day(s) with pay. `}
                    {sig.daysWithoutPay && `${sig.daysWithoutPay} day(s) without pay. `}
                    {sig.othersSpecify && `Others: ${sig.othersSpecify}`}
                  </p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
