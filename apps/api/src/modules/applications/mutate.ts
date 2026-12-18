/*
 * Every change to an existing application goes through mutate(): it locks the application row (so two
 * signatories acting at once take turns), checks the person may see it, runs the change, raises the
 * version, saves, and sends the emails only after the change is committed.
 */
import type { Employee } from '@prisma/client';
import { fullName, type ApplicationDetail } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { Db } from '../audit/audit.service';
import { notifyApplicant, notifyHr, notifySigners, Outbox } from '../notify/notify.service';
import {
  activeSignatures,
  loadApp,
  loadCtx,
  type App,
  type Ctx,
  type Signatures,
} from './applications.model';
import { detail } from './applications.dto';
import { canView, eligibleSigners, waitingFor } from './signers';

export interface Change {
  ctx: Ctx;
  tx: Db;
  app: App;
  sigs: Signatures;
  outbox: Outbox;
}

/** Extra columns a change may set besides the App fields mutate() always saves. */
export interface Extra {
  closedAt?: Date;
  filedById?: string;
}

export async function mutate(
  actor: Actor,
  applicationId: string,
  change: (c: Change) => Promise<Extra | void>,
): Promise<ApplicationDetail> {
  const outbox = new Outbox();
  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM applications WHERE id = ${applicationId} FOR UPDATE`;
    if (locked.length === 0) {
      throw new AppError('NOT_FOUND', 'Application not found.');
    }
    const ctx = await loadCtx(tx);
    const app = await loadApp(tx, applicationId);
    const sigs = await activeSignatures(tx, applicationId);
    if (!canView(ctx, actor.employee, app, sigs)) {
      throw new AppError('NOT_FOUND', 'Application not found.');
    }

    const extra = (await change({ ctx, tx, app, sigs, outbox })) ?? {};
    app.version += 1;
    await tx.application.update({
      where: { id: app.id },
      data: {
        currentStep: app.currentStep,
        status: app.status,
        hrRemarks: app.hrRemarks,
        cancelReason: app.cancelReason,
        version: app.version,
        ...extra,
      },
    });
    return await detail(ctx, actor.employee, app, await activeSignatures(tx, applicationId));
  });
  await outbox.send();
  return result;
}

/** Moves to the next step, or to HR filing after the last one, and queues the emails for it. */
export function advance(c: Change): void {
  const { ctx, app, outbox } = c;
  app.currentStep += 1;
  const applicant: Employee | undefined = ctx.employees.get(app.applicantId);
  const next = app.flow[app.currentStep];
  if (next === undefined) {
    app.status = 'FOR_FILING';
    notifyApplicant(outbox, app, applicant, '');
    // The leave officer for the applicant's group (Ace, 2026-12-18).
    const officerRole = applicant?.employmentType === 'COS' ? 'LEAVE_COS' : 'LEAVE_REGULAR';
    const hrStaff = [...ctx.employees.values()].filter(
      (person) => person.isActive && person.roles.includes(officerRole),
    );
    notifyHr(outbox, app, hrStaff, ctx.settings.hrNotifyEmail);
    return;
  }
  const signers = eligibleSigners(ctx, app, next).map((entry) => entry.employee);
  notifySigners(outbox, app, signers, fullName(app));
  notifyApplicant(outbox, app, applicant, waitingFor(ctx, app));
}
