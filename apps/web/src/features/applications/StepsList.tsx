/*
 * Part 7 of the form as the GAS app's "Signatures" list: a numbered dot per step (a tick when signed,
 * blue when it is this step's turn), who signs it, and what each signer decided, with the 7.A credits
 * and 7.C days when given.
 */
import type { StepDto } from '@leave/shared';

const DECISION_TEXT: Record<string, string> = {
  CERTIFIED: 'Certified the leave credits',
  FOR_APPROVAL: 'Recommended for approval',
  FOR_DISAPPROVAL: 'Recommended for disapproval',
  APPROVED: 'Approved',
  DISAPPROVED: 'Disapproved',
};

function StepItem({ step }: { step: StepDto }) {
  const sig = step.signature;
  return (
    <li>
      <span className={`dot ${step.state}`} aria-hidden="true">
        {step.state === 'DONE' ? '✓' : step.index + 1}
      </span>
      <div>
        <b className="font-semibold">{step.label}</b>
        {sig ? (
          <div className="text-[0.8125rem]">
            {DECISION_TEXT[sig.decision] ?? sig.decision}
            {sig.reason ? `: ${sig.reason}` : ''}
            <div className="text-ink-2">
              {[sig.signerName, sig.signerTitle].filter(Boolean).join(', ') || 'Signatory'} ·{' '}
              {sig.method === 'ESIGN' ? 'E-signed' : 'Signed on paper'} · {sig.signedAt}
              {sig.recordedByName ? ` · recorded by ${sig.recordedByName}` : ''}
            </div>
            {sig.credits && (
              <div className="text-ink-2">
                Credits as of {sig.credits.asOf || '—'}: VL {sig.credits.vlEarned || '—'} less{' '}
                {sig.credits.vlLess || '—'} = {sig.credits.vlBalance || '—'}; SL {sig.credits.slEarned || '—'}{' '}
                less {sig.credits.slLess || '—'} = {sig.credits.slBalance || '—'}
              </div>
            )}
            {(sig.daysWithPay || sig.daysWithoutPay || sig.othersSpecify) && (
              <div className="text-ink-2">
                {sig.daysWithPay && `${sig.daysWithPay} day(s) with pay. `}
                {sig.daysWithoutPay && `${sig.daysWithoutPay} day(s) without pay. `}
                {sig.othersSpecify && `Others: ${sig.othersSpecify}`}
              </div>
            )}
          </div>
        ) : (
          <div className="text-[0.8125rem] text-ink-2">
            {step.state === 'CURRENT'
              ? 'Waiting for: '
              : step.state === 'SKIPPED'
                ? 'Not needed. '
                : 'Next: '}
            {step.state !== 'SKIPPED' && step.assignee}
          </div>
        )}
      </div>
    </li>
  );
}

export function StepsList({ steps }: { steps: StepDto[] }) {
  return (
    <ol className="steps">
      {steps.map((step) => (
        <StepItem key={step.index} step={step} />
      ))}
    </ol>
  );
}
