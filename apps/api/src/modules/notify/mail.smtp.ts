/*
 * Sends email through an SMTP server (MAIL_PROVIDER=smtp). Meant for when Google Cloud is blocked for the
 * office account: Google Workspace's smtp.gmail.com with the region10 address and an App Password
 * (docs/google-setup.md, "If Google Cloud is blocked"). Plain text only, like the Gmail API sender.
 * A failed send throws; callers decide what that means (notify.service.ts logs it and carries on).
 */
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { env, fromRepoRoot } from '../../config/env';
import type { MailMessage } from './mail.service';

export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
}

/** The small part of a nodemailer transport this file uses, so tests can pass a fake one. */
export interface SmtpTransport {
  sendMail(mail: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

export function smtpSettingsFromEnv(): SmtpSettings {
  const password =
    env.SMTP_PASSWORD_FILE !== ''
      ? readFileSync(fromRepoRoot(env.SMTP_PASSWORD_FILE), 'utf8').trim()
      : env.SMTP_PASSWORD;
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    password,
    from: env.SMTP_FROM,
  };
}

export function createSmtpTransport(settings: SmtpSettings): SmtpTransport {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    // Port 587: insist on STARTTLS so the password never crosses the network unencrypted.
    requireTLS: !settings.secure && settings.port === 587,
    auth: settings.user !== '' ? { user: settings.user, pass: settings.password } : undefined,
    // Never read files or URLs named inside a message.
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

/** Turns a message into what the transport sends. One recipient, plain text. */
export function smtpMail(message: MailMessage, from: string) {
  return { from, to: message.to, subject: message.subject, text: message.body };
}

let transport: SmtpTransport | null = null;
let from = '';

export async function sendWithSmtp(message: MailMessage, given?: { transport: SmtpTransport; from: string }) {
  if (given !== undefined) {
    await given.transport.sendMail(smtpMail(message, given.from));
    return;
  }
  if (transport === null) {
    const settings = smtpSettingsFromEnv();
    transport = createSmtpTransport(settings);
    from = settings.from;
  }
  await transport.sendMail(smtpMail(message, from));
}
