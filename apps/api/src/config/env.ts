/*
 * Reads the settings in .env and checks them with zod when the API starts. If a value is missing or
 * wrong, the API stops right away with a clear message instead of failing later in a confusing way.
 * Every other file reads settings from `env` here, never from process.env directly.
 */
import path from 'node:path';
import { config } from 'dotenv';
import { z } from 'zod';
import { DEFAULT_SESSION_HOURS, GOVMAIL_DOMAIN } from '@leave/shared';

// The repo root is four folders above this file (apps/api/src/config → repo root).
const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

// Load the repo-root .env. Variables already set (for example by tests or Docker) are NOT overridden.
config({ path: path.join(REPO_ROOT, '.env'), quiet: true });

/** Splits "http://a, http://b" into a list of origins. */
function originList(value: string): string[] {
  const parts = value.split(',').map((part) => part.trim());
  return parts.filter((part) => part.length > 0).map((url) => new URL(url).origin);
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5100),
  // One or more web app addresses allowed to call the API (CORS), separated by commas.
  FRONTEND_URL: z.string().min(1).transform(originList),
  // Public address of the app, used in email links.
  APP_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  // Number of reverse proxies (Caddy) in front of the API, so rate limits see the real client address.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  SESSION_HOURS: z.coerce.number().positive().max(72).default(DEFAULT_SESSION_HOURS),
  GOOGLE_CLIENT_ID: z.string().default(''),
  // Administrators registered when the API starts (if not registered yet), with the ADMIN and HR roles:
  // "Full Name <name@example.com>" or just the address, separated by commas. Kept in .env, not in Git.
  ADMIN_EMAILS: z.string().default(''),
  GOVMAIL_DOMAIN: z
    .string()
    .min(3)
    .default(GOVMAIL_DOMAIN)
    .transform((domain) => domain.toLowerCase()),
  // How email is sent: "log" writes it to the API log (development only); "apps_script" (the relay in
  // gas-relay/, no Google Cloud needed), "gmail_api" and "smtp" send it for real.
  MAIL_PROVIDER: z.enum(['log', 'apps_script', 'gmail_api', 'smtp']).default('log'),
  // The Apps Script relay (gas-relay/README.md): its /exec address and the shared secret (or a file with it).
  APPS_SCRIPT_RELAY_URL: z.string().default(''),
  APPS_SCRIPT_RELAY_SECRET: z.string().default(''),
  APPS_SCRIPT_RELAY_SECRET_FILE: z.string().default(''),
  // Gmail API settings (only read when MAIL_PROVIDER=gmail_api). See docs/google-setup.md.
  GMAIL_SENDER: z.string().default(''),
  GMAIL_CLIENT_ID: z.string().default(''),
  GMAIL_CLIENT_SECRET: z.string().default(''),
  GMAIL_REFRESH_TOKEN: z.string().default(''),
  // Instead of the three values above: a JSON file holding client_id, client_secret and refresh_token.
  GMAIL_CREDENTIALS_FILE: z.string().default(''),
  // SMTP settings (only read when MAIL_PROVIDER=smtp), for when Google Cloud is blocked. The defaults
  // are Google Workspace's: smtp.gmail.com, port 465 with TLS, the region10 address and an App Password.
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  // "true" = TLS from the start (port 465); "false" = STARTTLS (port 587) or a plain local test server.
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  // Instead of SMTP_PASSWORD: a file holding only the password (e.g. /app/secrets/smtp-password).
  SMTP_PASSWORD_FILE: z.string().default(''),
  // The From line, e.g. "DHSUD Region 10 Leave <region10@dhsud.gov.ph>".
  SMTP_FROM: z.string().default(''),
  // Where saved files (form PDFs, specimen signatures) go: "local" = a folder on the server,
  // "google_drive" = a private Drive folder of the region10 account (NOT TESTED YET, see docs/google-setup.md).
  STORAGE_PROVIDER: z.enum(['local', 'apps_script', 'google_drive']).default('local'),
  // The local folder, relative to the repo root unless absolute.
  STORAGE_DIR: z.string().default('storage'),
  GOOGLE_DRIVE_FOLDER_ID: z.string().default(''),
  // JSON file with client_id, client_secret and refresh_token for Drive; empty = use the Gmail values.
  DRIVE_CREDENTIALS_FILE: z.string().default(''),
  // Chromium used to turn the printed form into a PDF. Empty = Playwright's own browser.
  PDF_CHROMIUM_PATH: z.string().default(''),
});

/** Settings that are fine on their own but wrong together. */
function crossCheck(settings: z.infer<typeof envSchema>): string[] {
  const problems: string[] = [];
  if (settings.NODE_ENV === 'production' && settings.MAIL_PROVIDER === 'log') {
    problems.push(
      '  MAIL_PROVIDER: "log" only writes email to the log; production needs "gmail_api" or "smtp"',
    );
  }
  if (settings.STORAGE_PROVIDER === 'google_drive' && settings.GOOGLE_DRIVE_FOLDER_ID === '') {
    problems.push('  GOOGLE_DRIVE_FOLDER_ID: required when STORAGE_PROVIDER=google_drive');
  }
  if (settings.MAIL_PROVIDER === 'gmail_api' && settings.GMAIL_SENDER === '') {
    problems.push('  GMAIL_SENDER: required when MAIL_PROVIDER=gmail_api');
  }
  if (settings.MAIL_PROVIDER === 'apps_script' || settings.STORAGE_PROVIDER === 'apps_script') {
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(settings.APPS_SCRIPT_RELAY_URL)) {
      problems.push(
        "  APPS_SCRIPT_RELAY_URL: the relay's https://script.google.com/.../exec address is required",
      );
    }
    if (settings.APPS_SCRIPT_RELAY_SECRET_FILE === '' && settings.APPS_SCRIPT_RELAY_SECRET.length < 32) {
      problems.push(
        '  APPS_SCRIPT_RELAY_SECRET: at least 32 characters (or set APPS_SCRIPT_RELAY_SECRET_FILE)',
      );
    }
  }
  if (settings.MAIL_PROVIDER === 'smtp') {
    if (settings.SMTP_FROM === '') problems.push('  SMTP_FROM: required when MAIL_PROVIDER=smtp');
    if (settings.SMTP_USER !== '' && settings.SMTP_PASSWORD === '' && settings.SMTP_PASSWORD_FILE === '') {
      problems.push('  SMTP_PASSWORD or SMTP_PASSWORD_FILE: required when SMTP_USER is set');
    }
  }
  return problems;
}

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Say exactly which setting is wrong, then stop. (console here because the logger needs env first.)
  const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
  console.error(`The .env settings are not valid:\n${problems.join('\n')}`);
  process.exit(1);
}

const combinationProblems = crossCheck(parsed.data);
if (combinationProblems.length > 0) {
  console.error(`The .env settings are not valid:\n${combinationProblems.join('\n')}`);
  process.exit(1);
}

export const env = parsed.data;

/** A path from .env, relative to the repo root unless absolute. */
export const fromRepoRoot = (file: string): string => path.resolve(REPO_ROOT, file);

/** The folder for STORAGE_PROVIDER=local, as an absolute path. */
export const storageRoot = path.resolve(REPO_ROOT, env.STORAGE_DIR);
export type Env = typeof env;
