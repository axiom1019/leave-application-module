/*
 * Turns an application (and its signatures) into what the browser gets: a one-line summary for lists,
 * or the full detail with its signing steps and what the viewer may do now ("can").
 */
import type { Employee, Signature } from '@prisma/client';
import {
  formatInclusiveDates,
  fullName,
  leaveType,
  manilaDateTime,
  ROLE_LABELS,
  SECTION_LABELS,
  shownSignerTitle,
  STATUS_LABELS,
  type ApplicationDetail,
  type ApplicationSummary,
  type CreditsCert,
  type SignatureDto,
  type StepDto,
} from '@leave/shared';
import { dateToDay } from '../../lib/days';
import { isHr } from '../../middleware/authorize';
import type { App, Ctx, Signatures } from './applications.model';
import { creditsLeft, creditsPrefill } from './creditsCheck';
import { assigneeText, canSignNow, waitingFor } from './signers';

export function summary(ctx: Ctx, app: App): ApplicationSummary {
  let leaveTypeLabel: string = leaveType(app.leaveType).label;
  if (app.leaveType === 'OTHERS' && app.leaveTypeOther !== '') {
    leaveTypeLabel = `Others: ${app.leaveTypeOther}`;
  }
  return {
    applicationId: app.id,
    filedOn: app.filedOn,
    applicantId: app.applicantId,
    applicantName: fullName(app),
    divisionName: ctx.divisions.get(app.divisionId)?.name ?? app.office,
    divisionCode: ctx.divisions.get(app.divisionId)?.code ?? '',
    leaveType: app.leaveType,
    leaveTypeLabel,
    inclusiveDates: formatInclusiveDates(app.dates),
    firstDate: app.dates[0] ?? '',
    workingDays: app.workingDays,
    status: app.status,
    statusLabel: STATUS_LABELS[app.status],
    waitingFor: waitingFor(ctx, app),
  };
}

function creditsOf(sig: Signature): CreditsCert | null {
  const values = [sig.vlEarned, sig.vlLess, sig.vlBalance, sig.slEarned, sig.slLess, sig.slBalance];
  if (sig.creditsAsOf === null && values.every((value) => value === '')) {
    return null;
  }
  return {
    asOf: sig.creditsAsOf === null ? '' : dateToDay(sig.creditsAsOf),
    vlEarned: sig.vlEarned,
    vlLess: sig.vlLess,
    vlBalance: sig.vlBalance,
    slEarned: sig.slEarned,
    slLess: sig.slLess,
    slBalance: sig.slBalance,
  };
}

function nameOf(ctx: Ctx, employeeId: string | null): string {
  const person = employeeId === null ? undefined : ctx.employees.get(employeeId);
  return person === undefined ? '' : fullName(person);
}

function signatureDto(ctx: Ctx, sig: Signature): SignatureDto {
  return {
    signerName: nameOf(ctx, sig.signerId),
    signerTitle: shownSignerTitle(sig.signerTitle),
    method: sig.method,
    decision: sig.decision,
    reason: sig.reason,
    credits: creditsOf(sig),
    daysWithPay: sig.daysWithPay,
    daysWithoutPay: sig.daysWithoutPay,
    othersSpecify: sig.othersSpecify,
    signedAt: manilaDateTime(sig.signedAt.getTime()),
    recordedByName: nameOf(ctx, sig.recordedById),
  };
}

export function steps(ctx: Ctx, app: App, sigs: Signatures): StepDto[] {
  return app.flow.map((step, index) => {
    const sig = sigs.get(index);
    let state: StepDto['state'] = 'WAITING';
    if (sig !== undefined) {
      state = 'DONE';
    } else if (app.status === 'CANCELLED') {
      state = 'SKIPPED';
    } else if (index === app.currentStep && app.status === 'PENDING') {
      state = 'CURRENT';
    }
    return {
      index,
      signatory: step.signatory,
      section: step.section,
      label: `${ROLE_LABELS[step.signatory]}: ${SECTION_LABELS[step.section]}`,
      assignee: sig === undefined ? assigneeText(ctx, app, step) : '',
      state,
      signature: sig === undefined ? null : signatureDto(ctx, sig),
    };
  });
}

export async function detail(
  ctx: Ctx,
  viewer: Employee,
  app: App,
  sigs: Signatures,
): Promise<ApplicationDetail> {
  const me = viewer.id;
  const hr = isHr(viewer);
  const mine = app.applicantId === me;
  const signer = canSignNow(ctx, app, me);
  const last = sigs.get(app.currentStep - 1);
  const open = app.status === 'PENDING' || app.status === 'FOR_FILING';
  // The signer of 7.A (and HR) see the leave credits the app keeps, to copy onto the form.
  let creditsPrefillValue: CreditsCert | null = null;
  const step = app.status === 'PENDING' ? app.flow[app.currentStep] : undefined;
  if (step?.section === '7A' && (signer !== undefined || hr)) {
    creditsPrefillValue = await creditsPrefill(ctx, app);
  }

  return {
    ...summary(ctx, app),
    version: app.version,
    office: app.office,
    lastName: app.lastName,
    firstName: app.firstName,
    middleName: app.middleName,
    position: app.position,
    salary: app.salary,
    leaveTypeOther: app.leaveTypeOther,
    details: app.details,
    dates: app.dates,
    commutation: app.commutationRequested ? 'REQUESTED' : 'NOT_REQUESTED',
    steps: steps(ctx, app, sigs),
    hrRemarks: app.hrRemarks,
    cancelReason: app.cancelReason,
    creditsPrefill: creditsPrefillValue,
    creditsLeft: await creditsLeft(ctx, app),
    can: {
      cancel: app.status === 'PENDING' && sigs.size === 0 && (mine || hr),
      sign: signer !== undefined,
      esign: signer !== undefined && ctx.settings.esignEnabled && Boolean(viewer.signatureFileId),
      recordPaper: app.status === 'PENDING' && hr && !mine,
      withdraw: open && last !== undefined && last.signerId === me && last.recordedById === null,
      file: app.status === 'FOR_FILING' && hr && !mine,
      centralOffice: app.status === 'FORWARDED' && hr && !mine,
    },
  };
}
