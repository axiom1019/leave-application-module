/*
 * Sends email. Every feature calls sendMail(to, subject, body) and never cares how it goes out:
 * MAIL_PROVIDER in .env picks the provider. "log" (development) writes the message to the API log, so
 * you can read sign-in codes there; "gmail_api" sends it from the region10 account (mail.gmail.ts);
 * "apps_script" sends it from the region10 account through the relay in gas-relay/ (no Google Cloud);
 * "smtp" sends it through a mail server, e.g. Google Workspace with an App Password (mail.smtp.ts).
 */
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { sendWithGmailApi } from './mail.gmail';
import { sendWithSmtp } from './mail.smtp';
import { relay } from '../relay/relay.client';

export interface MailMessage {
  to: string;
  subject: string;
  body: string;
}

/** Development only: shows the whole email, code included, in the API's terminal. */
async function writeToLog(message: MailMessage): Promise<void> {
  const text = [
    'EMAIL (not sent: MAIL_PROVIDER=log)',
    `To: ${message.to}`,
    `Subject: ${message.subject}`,
    '',
    message.body,
  ].join('\n');
  logger.info(text);
}

export async function sendMail(to: string, subject: string, body: string): Promise<void> {
  const message: MailMessage = { to, subject, body };
  if (env.MAIL_PROVIDER === 'gmail_api') {
    await sendWithGmailApi(message);
    return;
  }
  if (env.MAIL_PROVIDER === 'apps_script') {
    await relay().call('sendMail', { to, subject, text: body });
    return;
  }
  if (env.MAIL_PROVIDER === 'smtp') {
    await sendWithSmtp(message);
    return;
  }
  // env.ts already refuses MAIL_PROVIDER=log in production; this is a second lock.
  if (env.NODE_ENV === 'production') {
    throw new Error('MAIL_PROVIDER=log cannot be used in production');
  }
  await writeToLog(message);
}
