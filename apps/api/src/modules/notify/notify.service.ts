/*
 * Leave emails, worded as in the GAS app's notify.ts. The rules:
 * - No email ever names the type of leave, the illness or any other leave detail.
 * - Personal addresses (staff without govmail, COS) get only the status and a link.
 * - govmail addresses may also see the applicant's name and the application number.
 * - Sending never fails the action that caused it: emails wait in an Outbox and go out after the
 *   database change is saved; a failed send is logged and forgotten.
 */
import type { Employee } from '@prisma/client';
import { STATUS_LABELS, type ApplicationStatus } from '@leave/shared';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { sendMail } from './mail.service';

interface Mail {
  to: string;
  subject: string;
  body: string;
}

/** The little an email may say about an application. */
interface AppRef {
  id: string;
  status: ApplicationStatus;
}

export function isGovmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${env.GOVMAIL_DOMAIN}`);
}

/** Collects emails during a transaction; send() them once it has committed. */
export class Outbox {
  private readonly mails: Mail[] = [];

  add(to: string, subject: string, body: string): void {
    if (to === '') {
      return;
    }
    const footer = `\n\nOpen the Online Application for Leave: ${env.APP_URL}\n\nThis is an automatic message. Please do not reply.`;
    this.mails.push({ to, subject, body: body + footer });
  }

  get size(): number {
    return this.mails.length;
  }

  async send(): Promise<void> {
    for (const mail of this.mails) {
      try {
        await sendMail(mail.to, mail.subject, mail.body);
      } catch (error) {
        logger.error({ subject: mail.subject, err: error }, 'Email failed');
      }
    }
    this.mails.length = 0;
  }
}

/** `waitingFor` is e.g. "Division Chief (Juan Dela Cruz)", only used while the application is pending. */
export function notifyApplicant(
  outbox: Outbox,
  app: AppRef,
  applicant: Employee | undefined,
  waitingFor: string,
): void {
  if (applicant === undefined) {
    return;
  }
  const label = STATUS_LABELS[app.status];
  if (isGovmail(applicant.email)) {
    let status = label;
    if (app.status === 'PENDING' && waitingFor !== '') {
      status = `${STATUS_LABELS.PENDING}: ${waitingFor}`;
    }
    outbox.add(
      applicant.email,
      `Leave application ${app.id}: ${label}`,
      `Your leave application ${app.id} is now: ${status}.`,
    );
    return;
  }
  outbox.add(
    applicant.email,
    'Your leave application has an update',
    `Your leave application status is now: ${label}.`,
  );
}

export function notifySigners(outbox: Outbox, app: AppRef, signers: Employee[], applicantName: string): void {
  for (const signer of signers) {
    if (isGovmail(signer.email)) {
      outbox.add(
        signer.email,
        `For your signature: leave application ${app.id}`,
        `The leave application ${app.id} of ${applicantName} is waiting for your action.`,
      );
    } else {
      outbox.add(
        signer.email,
        'A leave application is waiting for your action',
        'A leave application is waiting for your action.',
      );
    }
  }
}

/** Goes to the HR notice address from Settings, or else to every active HR staff member. */
export function notifyHr(outbox: Outbox, app: AppRef, hrStaff: Employee[], hrNotifyEmail: string): void {
  const addresses = hrNotifyEmail !== '' ? [hrNotifyEmail] : hrStaff.map((person) => person.email);
  for (const email of addresses) {
    if (isGovmail(email)) {
      outbox.add(
        email,
        `For filing: leave application ${app.id}`,
        `All signatories have acted on leave application ${app.id}. It is ready for HR filing.`,
      );
    } else {
      outbox.add(
        email,
        'A leave application is ready for filing',
        'A leave application is ready for HR filing.',
      );
    }
  }
}
