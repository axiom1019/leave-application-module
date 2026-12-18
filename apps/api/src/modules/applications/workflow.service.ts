/*
 * Signing part 7 of the form, step by step: a signatory signs their own step (on paper, or with their
 * e-signature); HR records a hand signature already on the paper form; the last signer may take their
 * signature back before the next one acts; and the applicant or HR may cancel before anyone signs.
 */
import type { Employee } from '@prisma/client';
import {
  ROLE_LABELS,
  type ApplicationDetail,
  type RecordPaperInput,
  type Section,
  type SignInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { isLeaveOfficer } from '@leave/shared';
import { rolesOf } from '../../middleware/authorize';
import { audit } from '../audit/audit.service';
import { sectionToDb, type FlowStep, type Signatures } from './applications.model';
import { advance, mutate, type Change } from './mutate';
import { canSignNow, eligibleSigners, handles, requireHandles, type Eligible } from './signers';

type Decision = SignInput['decision'];
type StepInput = Omit<SignInput, 'method'>;

/** What each section may decide. */
const DECISIONS: Record<Section, Decision[]> = {
  '7A': ['CERTIFIED'],
  '7B': ['FOR_APPROVAL', 'FOR_DISAPPROVAL'],
  '7C': ['APPROVED', 'DISAPPROVED'],
};

function checkDecision(section: Section, input: StepInput, method: 'PAPER' | 'ESIGN'): void {
  if (!DECISIONS[section].includes(input.decision)) {
    throw new AppError('VALIDATION', 'That decision does not apply to this section.');
  }
  const against = input.decision === 'FOR_DISAPPROVAL' || input.decision === 'DISAPPROVED';
  // On paper the reason is written on the form; for an e-signature it must be typed here.
  if (against && method === 'ESIGN' && !input.reason) {
    throw new AppError('VALIDATION', 'Give the reason for disapproval.', [
      { path: 'reason', message: 'Required' },
    ]);
  }
}

function checkPending(c: Change, version: number, staleMessage: string): FlowStep {
  if (c.app.status !== 'PENDING') {
    throw new AppError('CONFLICT', 'This application is no longer waiting for signatures.');
  }
  if (c.app.version !== version) {
    throw new AppError('STALE_VERSION', staleMessage);
  }
  const step = c.app.flow[c.app.currentStep];
  if (step === undefined) {
    throw new AppError('CONFLICT', 'Nothing to sign.');
  }
  return step;
}

/** 7.A: balance = earned less this application. 7.C: days with and without pay fit the application. */
function checkNumbers(
  workingDays: number | { toNumber(): number },
  credits: StepInput['credits'],
  final: StepInput | undefined,
): void {
  const days = typeof workingDays === 'number' ? workingDays : workingDays.toNumber();
  const n = (value: string | undefined) => (value ? Number(value.replace(/,/g, '')) : null);
  if (final !== undefined) {
    const total = (n(final.daysWithPay) ?? 0) + (n(final.daysWithoutPay) ?? 0);
    if (total > days + 1e-9) {
      const message = `Days with and without pay add up to ${total}, but the application is for ${days} working day${days === 1 ? '' : 's'}.`;
      throw new AppError('VALIDATION', message, [{ path: 'daysWithPay', message }]);
    }
  }
  if (credits !== undefined) {
    const pairs = [
      ['Vacation leave', credits.vlEarned, credits.vlLess, credits.vlBalance],
      ['Sick leave', credits.slEarned, credits.slLess, credits.slBalance],
    ] as const;
    for (const [label, earned, less, balance] of pairs) {
      const [e, l, b] = [n(earned), n(less), n(balance)];
      if (e !== null && l !== null && b !== null && Math.abs(e - l - b) > 0.0005) {
        throw new AppError(
          'VALIDATION',
          `${label}: ${e} less ${l} is ${Math.round((e - l) * 1000) / 1000}, not ${b}.`,
        );
      }
    }
  }
}

async function writeSignature(
  c: Change,
  step: FlowStep,
  signer: { employee: Employee; title: string },
  method: 'PAPER' | 'ESIGN',
  input: StepInput,
  recordedById: string | null,
): Promise<void> {
  const credits = step.section === '7A' ? input.credits : undefined;
  const final = step.section === '7C';
  checkNumbers(c.app.workingDays, credits, final ? input : undefined);
  await c.tx.signature.create({
    data: {
      applicationId: c.app.id,
      stepIndex: c.app.currentStep,
      section: sectionToDb(step.section),
      signatory: step.signatory,
      signerId: signer.employee.id,
      signerTitle: signer.title,
      method,
      decision: input.decision,
      reason: input.reason ?? '',
      creditsAsOf: credits?.asOf ? dayToDate(credits.asOf) : null,
      vlEarned: credits?.vlEarned ?? '',
      vlLess: credits?.vlLess ?? '',
      vlBalance: credits?.vlBalance ?? '',
      slEarned: credits?.slEarned ?? '',
      slLess: credits?.slLess ?? '',
      slBalance: credits?.slBalance ?? '',
      daysWithPay: final ? (input.daysWithPay ?? '') : '',
      daysWithoutPay: final ? (input.daysWithoutPay ?? '') : '',
      othersSpecify: final ? (input.othersSpecify ?? '') : '',
      recordedById,
    },
  });
}

/**
 * The OIC Regional Director is one of the Division Chiefs (Ace's rule). A chief who already signed this
 * application (for example as its Division Chief) may not also approve it as OIC: the Regional Director
 * or the next OIC does. GAS had no such rule; this is our guess at what the office wants.
 */
function refuseOicWhoSignedBefore(c: { sigs: Signatures }, signer: Eligible): void {
  if (signer.oic && [...c.sigs.values()].some((sig) => sig.signerId === signer.employee.id)) {
    throw new AppError(
      'FORBIDDEN',
      'You already signed this application, so you cannot also approve it as OIC Regional Director. The Regional Director signs it.',
    );
  }
}

/** A signatory signs their own step: on paper (they mark it signed) or with their e-signature. */
export function sign(actor: Actor, applicationId: string, input: SignInput): Promise<ApplicationDetail> {
  return mutate(actor, applicationId, async (c) => {
    const step = checkPending(
      c,
      input.version,
      'The application changed while you were reviewing it. Please review it again.',
    );
    const me = canSignNow(c.ctx, c.app, actor.employee.id);
    if (me === undefined) {
      throw new AppError('FORBIDDEN', 'Only the signatory named for this section can sign it.');
    }
    refuseOicWhoSignedBefore(c, me);
    if (input.method === 'ESIGN') {
      if (!c.ctx.settings.esignEnabled) {
        throw new AppError('FORBIDDEN', 'E-signing is not switched on yet.');
      }
      if (!me.employee.signatureFileId) {
        throw new AppError('VALIDATION', 'Upload your specimen signature first (My signature).');
      }
    }
    checkDecision(step.section, input, input.method);
    await writeSignature(c, step, me, input.method, input, null);
    await audit(c.tx, actor, input.method === 'ESIGN' ? 'ESIGN' : 'SIGN_PAPER', c.app.id, {
      step: c.app.currentStep,
      section: step.section,
      decision: input.decision,
      as: me.title,
    });
    advance(c);
  });
}

/** HR records a hand signature that is already on the paper form. */
export function recordPaper(
  actor: Actor,
  applicationId: string,
  input: RecordPaperInput,
): Promise<ApplicationDetail> {
  if (!isLeaveOfficer(rolesOf(actor.employee))) {
    throw new AppError('FORBIDDEN', 'Only a leave officer can record paper signatures.');
  }
  return mutate(actor, applicationId, async (c) => {
    requireHandles(c.ctx, actor.employee, c.app);
    const step = checkPending(c, input.version, 'The application changed. Please review it again.');
    if (c.app.applicantId === actor.employee.id) {
      throw new AppError('FORBIDDEN', 'You cannot record signatures on your own application.');
    }
    const eligible = eligibleSigners(c.ctx, c.app, step);
    const chooseSigner = () =>
      new AppError('VALIDATION', 'Choose who signed the form.', [
        { path: 'signerEmployeeId', message: 'Choose who signed' },
      ]);

    let signer: Eligible;
    if (input.signerEmployeeId) {
      const person = c.ctx.employees.get(input.signerEmployeeId);
      if (person === undefined || person.id === c.app.applicantId) {
        throw chooseSigner();
      }
      const listed = eligible.find((entry) => entry.employee.id === person.id);
      signer = listed ?? { employee: person, title: person.position || ROLE_LABELS[step.signatory] };
    } else if (eligible.length === 1 && eligible[0] !== undefined) {
      signer = eligible[0];
    } else {
      throw chooseSigner();
    }

    refuseOicWhoSignedBefore(c, signer);
    checkDecision(step.section, input, 'PAPER');
    await writeSignature(c, step, signer, 'PAPER', input, actor.employee.id);
    await audit(c.tx, actor, 'RECORD_PAPER_SIGNATURE', c.app.id, {
      step: c.app.currentStep,
      section: step.section,
      decision: input.decision,
      signer: signer.employee.id,
    });
    advance(c);
  });
}

/** The signer takes back their own signature, only while the next signatory hasn't acted. */
export function withdraw(actor: Actor, applicationId: string): Promise<ApplicationDetail> {
  return mutate(actor, applicationId, async (c) => {
    if (c.app.status !== 'PENDING' && c.app.status !== 'FOR_FILING') {
      throw new AppError('CONFLICT', 'This application is already closed.');
    }
    const last = c.sigs.get(c.app.currentStep - 1);
    if (last === undefined || last.signerId !== actor.employee.id || last.recordedById !== null) {
      throw new AppError(
        'FORBIDDEN',
        'Only the person who signed last can withdraw, and only before the next signatory acts.',
      );
    }
    await c.tx.signature.update({ where: { id: last.id }, data: { withdrawnAt: new Date() } });
    c.app.currentStep -= 1;
    c.app.status = 'PENDING';
    await audit(c.tx, actor, 'WITHDRAW_SIGNATURE', c.app.id, {
      step: last.stepIndex,
      section: last.section.slice(1),
    });
  });
}

export function cancel(
  actor: Actor,
  applicationId: string,
  reason: string | undefined,
): Promise<ApplicationDetail> {
  return mutate(actor, applicationId, async (c) => {
    if (c.app.applicantId !== actor.employee.id && !handles(c.ctx, actor.employee, c.app)) {
      throw new AppError('FORBIDDEN', 'Only the applicant or their leave officer can cancel.');
    }
    if (c.app.status !== 'PENDING' || c.sigs.size > 0) {
      throw new AppError('CONFLICT', 'An application can be cancelled only before anyone signs it. Ask HR.');
    }
    c.app.status = 'CANCELLED';
    c.app.cancelReason = reason ?? '';
    await audit(c.tx, actor, 'CANCEL', c.app.id, { reason: reason ?? '' });
    return { closedAt: new Date() };
  });
}
