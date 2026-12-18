/*
 * The printable form of an application with the signatures recorded so far, ported from the GAS app's
 * printout.ts: the region's Wellness Leave form (FORM-ASHRDD-031) for COS wellness leave, CSC Form
 * No. 6 for everything else. Also its PDF, and the PDF HR's filing archives in storage.
 */
import { CREDIT_RULES, OIC_RD_TITLE, shownSignerTitle, type Section } from '@leave/shared';
import type { Signature } from '@prisma/client';
import type { Actor } from '../../lib/actor';
import { dateToDay } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import type { Db } from '../audit/audit.service';
import {
  activeSignatures,
  loadApp,
  loadCtx,
  type App,
  type Ctx,
  type Signatures,
} from '../applications/applications.model';
import { canView, eligibleSigners } from '../applications/signers';
import { storage } from '../storage/storage.service';
import { renderForm6 } from './form6';
import type { FormView, PrintSignature, SectionView } from './form.parts';
import { htmlToPdf } from './pdf.service';
import { renderWellnessForm } from './wellnessForm';
import { yearlyOpening } from '../credits/credits.rules';

async function imageOf(fileId: string | null | undefined): Promise<string | null> {
  if (!fileId) {
    return null;
  }
  const bytes = await storage().read(fileId);
  return bytes === null ? null : bytes.toString('base64');
}

function printed(sig: Signature): PrintSignature {
  return {
    section: sig.section.slice(1) as Section,
    method: sig.method,
    decision: sig.decision,
    reason: sig.reason,
    signedAt: sig.signedAt,
    credits: {
      asOf: sig.creditsAsOf === null ? '' : dateToDay(sig.creditsAsOf),
      vlEarned: sig.vlEarned,
      vlLess: sig.vlLess,
      vlBalance: sig.vlBalance,
      slEarned: sig.slEarned,
      slLess: sig.slLess,
      slBalance: sig.slBalance,
    },
    daysWithPay: sig.daysWithPay,
    daysWithoutPay: sig.daysWithoutPay,
    othersSpecify: sig.othersSpecify,
  };
}

/** COS wellness leave prints on FORM-ASHRDD-031; regular staff's prints on CSC Form No. 6 (Others). */
function usesWellnessForm(ctx: Ctx, app: App): boolean {
  return app.leaveType === 'WELLNESS' && ctx.employees.get(app.applicantId)?.employmentType === 'COS';
}

/** Wellness days the applicant has left in that year once this application (and earlier ones) count. */
async function wellnessLeft(db: Db, app: App): Promise<number> {
  const year = (app.dates[0] ?? app.filedOn).slice(0, 4);
  const rows = await db.application.findMany({
    where: {
      applicantId: app.applicantId,
      leaveType: 'WELLNESS',
      status: { in: ['PENDING', 'FOR_FILING', 'FORWARDED', 'APPROVED'] },
      id: { lte: app.id },
    },
    select: { dates: true, filedOn: true, workingDays: true },
  });
  const card = await db.leaveCredit.findUnique({ where: { employeeId: app.applicantId } });
  const opening = yearlyOpening(
    {
      asOf: card === null ? '' : dateToDay(card.asOf),
      splLeft: null,
      flLeft: null,
      wellnessLeft:
        card === undefined || card === null || card.wellnessLeft === null ? null : Number(card.wellnessLeft),
    },
    'WELLNESS',
    year,
  );
  let used = 0;
  for (const row of rows) {
    const first = row.dates.map(dateToDay).sort()[0] ?? dateToDay(row.filedOn);
    if (first.slice(0, 4) === year && (opening === null || first > opening.asOf)) {
      used += Number(row.workingDays);
    }
  }
  return Math.max(0, CREDIT_RULES.wellnessDays - (opening?.usedBefore ?? 0) - used);
}

export async function formHtml(ctx: Ctx, app: App, sigs: Signatures): Promise<string> {
  const sections: Partial<Record<Section, SectionView>> = {};
  let cao: SectionView | undefined;
  for (const [index, step] of app.flow.entries()) {
    const sig = sigs.get(index);
    const view: SectionView = {
      section: step.section,
      name: '',
      title: '',
      signature: null,
      imageBase64: null,
    };
    if (sig !== undefined) {
      const signer = ctx.employees.get(sig.signerId);
      view.name =
        signer === undefined
          ? ''
          : `${signer.firstName} ${signer.middleName ? `${signer.middleName[0]}. ` : ''}${signer.lastName}`;
      view.title = sig.signerTitle;
      // The OIC signs "For the Regional Director," with their own position (Ace's form, 2026-12-17).
      if (shownSignerTitle(sig.signerTitle) === OIC_RD_TITLE) {
        view.forRd = true;
        view.title = signer?.position ?? '';
      }
      view.signature = printed(sig);
      if (sig.method === 'ESIGN') {
        view.imageBase64 = await imageOf(signer?.signatureFileId);
      }
    } else {
      // Print the expected signatory's name when there is exactly one (the OIC while one is assigned for today).
      const list = eligibleSigners(ctx, app, step);
      if (list.length === 1 && list[0] !== undefined) {
        const person = list[0].employee;
        view.name = `${person.firstName} ${person.middleName ? `${person.middleName[0]}. ` : ''}${person.lastName}`;
        view.forRd = list[0].oic === true;
        view.title = view.forRd ? person.position : list[0].title;
      }
    }
    // The CAO's 7.B signature goes beside the Immediate Supervisor's, not over it.
    if (step.signatory === 'CAO') {
      cao = view;
    } else {
      sections[step.section] = view;
    }
  }
  const wellness = usesWellnessForm(ctx, app);
  const view: FormView = {
    app,
    agencyName: ctx.settings.agencyName,
    agencyAddress: ctx.settings.agencyAddress,
    sections,
    cao,
    applicantSignatureBase64: await imageOf(ctx.employees.get(app.applicantId)?.signatureFileId),
    remainingDays: wellness ? await wellnessLeft(ctx.db, app) : null,
  };
  return wellness ? renderWellnessForm(view) : renderForm6(view);
}

export function formFileName(app: App): string {
  const kind = app.leaveType === 'WELLNESS' ? 'Wellness Leave Application' : 'Application for Leave';
  return `${app.id} ${kind} - ${app.lastName}.pdf`;
}

/** The form of an application the person may see. */
export async function formFor(
  actor: Actor,
  applicationId: string,
): Promise<{ html: string; fileName: string }> {
  const ctx = await loadCtx(prisma);
  const app = await loadApp(prisma, applicationId);
  const sigs = await activeSignatures(prisma, applicationId);
  if (!canView(ctx, actor.employee, app, sigs)) {
    throw new AppError('NOT_FOUND', 'Application not found.');
  }
  return { html: await formHtml(ctx, app, sigs), fileName: formFileName(app) };
}

export async function pdfFor(
  actor: Actor,
  applicationId: string,
): Promise<{ bytes: Buffer; fileName: string }> {
  const form = await formFor(actor, applicationId);
  return { bytes: await htmlToPdf(form.html), fileName: form.fileName };
}

/**
 * After HR files an application: the final PDF (every signature recorded) goes into storage and its
 * key onto the application. A failure is logged and never undoes the filing (as in the GAS app).
 */
export async function archivePdf(applicationId: string): Promise<void> {
  try {
    const ctx = await loadCtx(prisma);
    const app = await loadApp(prisma, applicationId);
    const html = await formHtml(ctx, app, await activeSignatures(prisma, applicationId));
    const key = await storage().save('pdf', formFileName(app), await htmlToPdf(html), 'application/pdf');
    await prisma.application.update({ where: { id: applicationId }, data: { pdfFileId: key } });
  } catch (error) {
    logger.error({ applicationId, err: error }, 'PDF archive failed');
  }
}
