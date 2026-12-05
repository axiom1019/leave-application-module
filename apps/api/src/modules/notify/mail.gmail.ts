/*
 * Sends email through Gmail's REST API as the region10 account (MAIL_PROVIDER=gmail_api).
 * It signs in with an OAuth refresh token from .env or from a credentials file.
 * NOT TESTED YET: it needs the Google Cloud setup in docs/google-setup.md before it can be tried.
 */
import { readFileSync } from 'node:fs';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env';
import type { MailMessage } from './mail.service';

const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

interface GmailCredentials {
  client_id: string;
  client_secret: string;
  refresh_token: string;
}

function readCredentials(): GmailCredentials {
  if (env.GMAIL_CREDENTIALS_FILE !== '') {
    const fromFile = JSON.parse(readFileSync(env.GMAIL_CREDENTIALS_FILE, 'utf8')) as GmailCredentials;
    return fromFile;
  }
  return {
    client_id: env.GMAIL_CLIENT_ID,
    client_secret: env.GMAIL_CLIENT_SECRET,
    refresh_token: env.GMAIL_REFRESH_TOKEN,
  };
}

let client: OAuth2Client | null = null;

function gmailClient(): OAuth2Client {
  if (client === null) {
    const credentials = readCredentials();
    if (!credentials.client_id || !credentials.client_secret || !credentials.refresh_token) {
      throw new Error('Gmail sending is not set up: client id, client secret or refresh token is missing');
    }
    client = new OAuth2Client({ clientId: credentials.client_id, clientSecret: credentials.client_secret });
    client.setCredentials({ refresh_token: credentials.refresh_token });
  }
  return client;
}

/** Subjects may contain non-English letters, so they are encoded the way email headers require. */
function encodeHeader(text: string): string {
  return `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`;
}

/** Builds the raw email (RFC 2822) that Gmail expects, in URL-safe base64. */
function rawMessage(message: MailMessage): string {
  const lines = [
    `From: ${env.GMAIL_SENDER}`,
    `To: ${message.to}`,
    `Subject: ${encodeHeader(message.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    message.body,
  ];
  return Buffer.from(lines.join('\r\n'), 'utf8').toString('base64url');
}

export async function sendWithGmailApi(message: MailMessage): Promise<void> {
  await gmailClient().request({
    url: SEND_URL,
    method: 'POST',
    data: { raw: rawMessage(message) },
  });
}
