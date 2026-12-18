/*
 * HR's last steps. fileApplication(): HR files the signed paper copy, and the final status follows the
 * 7.C/7.D decision; leave with no 7.C step in the app (the Regional Director's own) is forwarded to
 * Central Office instead. recordCentralOffice(): HR records what Central Office decided on it.
 * The route then archives the final PDF (printout.service.ts archivePdf).
 */
import type { ApplicationDetail } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { AppError } from '../../lib/errors';
import { isLeaveOfficer } from '@leave/shared';
import { rolesOf } from '../../middleware/authorize';
import { requireHandles } from './signers';
import { audit } from '../audit/audit.service';
import { notifyApplicant } from '../notify/notify.service';
import { mutate } from './mutate';

export function fileApplication(
  actor: Actor,
  applicationId: string,
  remarks: string | undefined,
): Promise<ApplicationDetail> {
  if (!isLeaveOfficer(rolesOf(actor.employee))) {
    throw new AppError('FORBIDDEN', 'Only a leave officer can file applications.');
  }
  return mutate(actor, applicationId, async (c) => {
    requireHandles(c.ctx, actor.employee, c.app);
    const app = c.app;
    if (app.status !== 'FOR_FILING') {
      throw new AppError('CONFLICT', 'Only fully signed applications can be filed.');
    }
    if (app.applicantId === actor.employee.id) {
      throw new AppError('FORBIDDEN', 'Another HR staff member must file your own application.');
    }
    const finalStep = app.flow.findIndex((step) => step.section === '7C');
    if (finalStep < 0) {
      app.status = 'FORWARDED';
    } else if (c.sigs.get(finalStep)?.decision === 'DISAPPROVED') {
      app.status = 'DISAPPROVED';
    } else {
      app.status = 'APPROVED';
    }
    app.hrRemarks = remarks ?? '';
    await audit(c.tx, actor, 'FILE_BY_HR', app.id, { status: app.status, remarks: remarks ?? '' });
    notifyApplicant(c.outbox, app, c.ctx.employees.get(app.applicantId), '');
    if (app.status === 'FORWARDED') {
      return { filedById: actor.employee.id };
    }
    return { filedById: actor.employee.id, closedAt: new Date() };
  });
}

/** Forwarded leave stays on hold in the leave credits; once approved it is deducted like any other. */
export function recordCentralOffice(
  actor: Actor,
  applicationId: string,
  decision: 'APPROVED' | 'DISAPPROVED',
  remarks: string | undefined,
): Promise<ApplicationDetail> {
  if (!isLeaveOfficer(rolesOf(actor.employee))) {
    throw new AppError('FORBIDDEN', 'Only a leave officer can record the Central Office decision.');
  }
  return mutate(actor, applicationId, async (c) => {
    requireHandles(c.ctx, actor.employee, c.app);
    const app = c.app;
    if (app.status !== 'FORWARDED') {
      throw new AppError('CONFLICT', 'This application is not waiting for Central Office.');
    }
    if (app.applicantId === actor.employee.id) {
      throw new AppError('FORBIDDEN', 'Another HR staff member must record this on your own application.');
    }
    app.status = decision;
    if (remarks) {
      app.hrRemarks = [app.hrRemarks, remarks].filter(Boolean).join(' · ');
    }
    await audit(c.tx, actor, 'CENTRAL_OFFICE_DECISION', app.id, {
      status: app.status,
      remarks: remarks ?? '',
    });
    notifyApplicant(c.outbox, app, c.ctx.employees.get(app.applicantId), '');
    return { closedAt: new Date() };
  });
}
