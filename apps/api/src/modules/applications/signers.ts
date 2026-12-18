/*
 * Who signs what. flowFor() works out the signing steps when leave is filed; eligibleSigners() says
 * who may sign a step today (the applicant never signs their own); canView() says who may open an
 * application at all. Ported from the GAS app's applications.ts.
 */
import type { Employee } from '@prisma/client';
import {
  fullName,
  managesLeaveOf,
  OIC_RD_TITLE,
  ROLE_LABELS,
  seesLeaveOf,
  type EmploymentType,
} from '@leave/shared';
import { AppError } from '../../lib/errors';
import { rolesOf } from '../../middleware/authorize';
import type { App, Ctx, FlowStep, Oic, Signatures } from './applications.model';

export interface Eligible {
  employee: Employee;
  title: string;
  /** Signs as the OIC Regional Director assigned for today. */
  oic?: boolean;
}

/** OIC Regional Director assignments that cover `date`. */
export function oicOn(ctx: Ctx, date: string): Oic[] {
  return ctx.oics.filter((oic) => oic.startDate <= date && date <= oic.endDate);
}

function activeWithRole(ctx: Ctx, role: 'SUPERVISING_AO' | 'CAO' | 'REGIONAL_DIRECTOR'): Eligible[] {
  const out: Eligible[] = [];
  for (const person of ctx.employees.values()) {
    if (person.isActive && person.roles.includes(role)) {
      out.push({ employee: person, title: person.position || ROLE_LABELS[role] });
    }
  }
  return out;
}

/**
 * People who may sign this step today.
 * Division Chief: the chief set on the applicant's division.
 * Supervising AO and CAO: anyone with that role.
 * Regional Director: the OIC whose term covers the filing date, else the OIC on duty today, else anyone
 * with that role.
 */
export function eligibleSigners(ctx: Ctx, app: App, step: FlowStep): Eligible[] {
  let out: Eligible[] = [];
  if (step.signatory === 'DIVISION_CHIEF') {
    const chiefId = ctx.divisions.get(app.divisionId)?.chiefEmployeeId ?? '';
    const chief = ctx.employees.get(chiefId);
    if (chief?.isActive) {
      out.push({ employee: chief, title: chief.position || ROLE_LABELS.DIVISION_CHIEF });
    }
  } else if (step.signatory === 'REGIONAL_DIRECTOR') {
    // The OIC whose term covers the day the leave was filed signs in the RD's place, even after the term
    // ends and even if they were named after it was filed. Leave filed outside any OIC term goes to the OIC
    // on duty today, if there is one. Otherwise the RD signs, also when the OIC is the applicant or this
    // application's Division Chief (they signed it already; see refuseOicWhoSignedBefore).
    const hasChiefStep = app.flow.some((entry) => entry.signatory === 'DIVISION_CHIEF');
    const chiefId = hasChiefStep ? (ctx.divisions.get(app.divisionId)?.chiefEmployeeId ?? '') : '';
    for (const date of [app.filedOn, ctx.today]) {
      for (const oic of oicOn(ctx, date)) {
        const person = ctx.employees.get(oic.employeeId);
        const listed = out.some((entry) => entry.employee.id === oic.employeeId);
        const ownOrSigned = person?.id === app.applicantId || person?.id === chiefId;
        if (person?.isActive && !ownOrSigned && !listed) {
          out.push({ employee: person, title: OIC_RD_TITLE, oic: true });
        }
      }
      if (out.length > 0) {
        break;
      }
    }
    if (out.length === 0) {
      out = activeWithRole(ctx, 'REGIONAL_DIRECTOR');
    }
  } else {
    out = activeWithRole(ctx, step.signatory);
  }
  return out.filter((entry) => entry.employee.id !== app.applicantId);
}

export function currentStep(app: App): FlowStep | undefined {
  if (app.status !== 'PENDING') {
    return undefined;
  }
  return app.flow[app.currentStep];
}

/** Can this person sign the step the application is waiting on? */
export function canSignNow(ctx: Ctx, app: App, personId: string): Eligible | undefined {
  const step = currentStep(app);
  if (step === undefined) {
    return undefined;
  }
  return eligibleSigners(ctx, app, step).find((entry) => entry.employee.id === personId);
}

/** "Juan Dela Cruz (Chief, TSD) or …", or a note when nobody can sign. */
export function assigneeText(ctx: Ctx, app: App, step: FlowStep): string {
  const list = eligibleSigners(ctx, app, step);
  if (list.length === 0) {
    if (step.signatory === 'DIVISION_CHIEF') {
      return 'No Division Chief is set for this division (HR can record the paper signature)';
    }
    return `No ${ROLE_LABELS[step.signatory]} is registered`;
  }
  return list.map((entry) => `${fullName(entry.employee)} (${entry.title})`).join(' or ');
}

/** "Division Chief (Juan Dela Cruz)". Empty when the application is not waiting for a signature. */
export function waitingFor(ctx: Ctx, app: App): string {
  const step = currentStep(app);
  if (step === undefined) {
    return '';
  }
  const names = eligibleSigners(ctx, app, step).map((entry) => fullName(entry.employee));
  if (names.length === 0) {
    return ROLE_LABELS[step.signatory];
  }
  return `${ROLE_LABELS[step.signatory]} (${names.join(' or ')})`;
}

/** Regular or COS/JO: decides which leave officer handles the application (Ace, 2026-12-18). */
export function typeOf(ctx: Ctx, app: App): EmploymentType {
  return ctx.employees.get(app.applicantId)?.employmentType ?? 'REGULAR';
}

/** The leave officer for the applicant's group (or the administrator). */
export function handles(ctx: Ctx, person: Employee, app: App): boolean {
  return managesLeaveOf(rolesOf(person), typeOf(ctx, app));
}

export function requireHandles(ctx: Ctx, person: Employee, app: App): void {
  if (!handles(ctx, person, app)) {
    const group = typeOf(ctx, app) === 'REGULAR' ? 'regular' : 'COS/JO';
    throw new AppError('FORBIDDEN', `Only the leave officer for ${group} staff can do this.`);
  }
}

/**
 * The applicant, the leave officer of their group (and the viewer), anyone who signed it, and whoever
 * may sign it now. Everyone else gets "not found".
 */
export function canView(ctx: Ctx, person: Employee, app: App, sigs: Signatures): boolean {
  if (app.applicantId === person.id || seesLeaveOf(rolesOf(person), typeOf(ctx, app))) {
    return true;
  }
  for (const sig of sigs.values()) {
    if (sig.signerId === person.id) {
      return true;
    }
  }
  return canSignNow(ctx, app, person.id) !== undefined;
}

/** Heads a division, by role or by being named its chief. */
function isChief(ctx: Ctx, person: Employee): boolean {
  if (person.roles.includes('DIVISION_CHIEF')) {
    return true;
  }
  for (const division of ctx.divisions.values()) {
    if (division.isActive && division.chiefEmployeeId === person.id) {
      return true;
    }
  }
  return false;
}

/**
 * The signing steps for a new application, copied from Settings. A Division Chief's own leave, and
 * leave from a division with no chief (Legal, the Office of the RD), skip the Division Chief step,
 * unless that step is the final approval (7.C), which is never skipped.
 */
export function flowFor(ctx: Ctx, applicant: Employee, leaveType: string): FlowStep[] {
  // The Regional Director's own leave: the Supervising AO certifies credits, then HR forwards it to
  // DHSUD Central Office, which approves it outside this app (see recordCentralOffice).
  if (applicant.roles.includes('REGIONAL_DIRECTOR')) {
    return [{ signatory: 'SUPERVISING_AO', section: '7A' }];
  }
  const division = ctx.divisions.get(applicant.divisionId);
  const skipChief = isChief(ctx, applicant) || Boolean(division?.noChief);
  const flow: FlowStep[] = ctx.settings.signatoryFlow
    .filter((step) => !(skipChief && step.signatory === 'DIVISION_CHIEF' && step.section !== '7C'))
    .map((step) => ({ signatory: step.signatory, section: step.section }));

  // The CAO also recommends (7.B) right before final approval, when Settings say so and someone
  // holds the role. Not for the CAO's own leave, nor COS wellness leave (its form has no place for it).
  let caoExists = false;
  for (const person of ctx.employees.values()) {
    if (person.isActive && person.roles.includes('CAO') && person.id !== applicant.id) {
      caoExists = true;
    }
  }
  const cosWellness = leaveType === 'WELLNESS' && applicant.employmentType === 'COS';
  if (ctx.settings.caoRecommends && caoExists && !cosWellness && !applicant.roles.includes('CAO')) {
    const finalAt = flow.findIndex((step) => step.section === '7C');
    flow.splice(finalAt < 0 ? flow.length : finalAt, 0, { signatory: 'CAO', section: '7B' });
  }
  return flow;
}
