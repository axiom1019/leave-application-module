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
  // How email is sent: "log" writes it to the API log (development only), "gmail_api" sends it for real.
  MAIL_PROVIDER: z.enum(['log', 'gmail_api']).default('log'),
  // Gmail API settings (only read when MAIL_PROVIDER=gmail_api). See docs/google-setup.md.
  GMAIL_SENDER: z.string().default(''),
  GMAIL_CLIENT_ID: z.string().default(''),
  GMAIL_CLIENT_SECRET: z.string().default(''),
  GMAIL_REFRESH_TOKEN: z.string().default(''),
  // Instead of the three values above: a JSON file holding client_id, client_secret and refresh_token.
  GMAIL_CREDENTIALS_FILE: z.string().default(''),
  // Where saved files (form PDFs, specimen signatures) go: "local" = a folder on the server,
  // "google_drive" = a private Drive folder of the region10 account (NOT TESTED YET, see docs/google-setup.md).
  STORAGE_PROVIDER: z.enum(['local', 'google_drive']).default('local'),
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
    problems.push('  MAIL_PROVIDER: "log" only writes email to the log; production needs "gmail_api"');
  }
  if (settings.STORAGE_PROVIDER === 'google_drive' && settings.GOOGLE_DRIVE_FOLDER_ID === '') {
    problems.push('  GOOGLE_DRIVE_FOLDER_ID: required when STORAGE_PROVIDER=google_drive');
  }
  if (settings.MAIL_PROVIDER === 'gmail_api' && settings.GMAIL_SENDER === '') {
    problems.push('  GMAIL_SENDER: required when MAIL_PROVIDER=gmail_api');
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

/** The folder for STORAGE_PROVIDER=local, as an absolute path. */
export const storageRoot = path.resolve(REPO_ROOT, env.STORAGE_DIR);
export type Env = typeof env;
