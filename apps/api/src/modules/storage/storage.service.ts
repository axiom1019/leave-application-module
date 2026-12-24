/*
 * Saved files: the PDF of each filed form and each person's specimen signature, like the GAS app's
 * private Drive folders. STORAGE_PROVIDER=local keeps them in a folder on the server (STORAGE_DIR);
 * google_drive puts them in a private Drive folder of the region10 account (NOT TESTED YET: it needs
 * the OAuth token in docs/google-setup.md); apps_script puts them in region10's Drive through the relay
 * in gas-relay/ (no Google Cloud). The database keeps only the key the save returns. Drive files from
 * either route, and those imported from the GAS app, are kept as `gdrive:<id>`.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OAuth2Client } from 'google-auth-library';
import { env, storageRoot } from '../../config/env';
import { relay, type RelayClient } from '../relay/relay.client';

export type FileKind = 'pdf' | 'signature' | 'document';

export interface Storage {
  /** Saves the bytes and returns the key to keep in the database. */
  save(kind: FileKind, name: string, bytes: Buffer, mimeType: string): Promise<string>;
  /** The bytes, or null when the file is gone. */
  read(key: string): Promise<Buffer | null>;
}

/** Joins a key onto the folder and refuses anything that would step outside it. */
export function resolveInside(root: string, key: string): string {
  const full = path.resolve(root, key);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error('Storage key points outside the storage folder');
  }
  return full;
}

/** Keeps letters, digits, spaces, dots and dashes of a file name. */
function safeName(name: string): string {
  return name.replace(/[^A-Za-z0-9 ._-]/g, '_').slice(0, 120);
}

export class LocalStorage implements Storage {
  constructor(private readonly root: string) {}

  async save(kind: FileKind, name: string, bytes: Buffer, _mimeType?: string): Promise<string> {
    const key = `${kind}/${randomUUID()}-${safeName(name)}`;
    const full = resolveInside(this.root, key);
    await mkdir(path.dirname(full), { recursive: true, mode: 0o700 });
    await writeFile(full, bytes, { flag: 'wx', mode: 0o600 });
    return key;
  }

  async read(key: string): Promise<Buffer | null> {
    try {
      return await readFile(resolveInside(this.root, key));
    } catch {
      return null;
    }
  }
}

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_ID = /^[A-Za-z0-9_-]+$/;

type HeadersProvider = () => Promise<Record<string, string>>;

function driveHeaders(): HeadersProvider {
  let credentials = {
    client_id: env.GMAIL_CLIENT_ID,
    client_secret: env.GMAIL_CLIENT_SECRET,
    refresh_token: env.GMAIL_REFRESH_TOKEN,
  };
  const file = env.DRIVE_CREDENTIALS_FILE || env.GMAIL_CREDENTIALS_FILE;
  if (file !== '') {
    credentials = JSON.parse(readFileSync(file, 'utf8')) as typeof credentials;
  }
  const client = new OAuth2Client({
    clientId: credentials.client_id,
    clientSecret: credentials.client_secret,
  });
  client.setCredentials({ refresh_token: credentials.refresh_token });
  return async () => {
    const { token } = await client.getAccessToken();
    return { Authorization: `Bearer ${token ?? ''}` };
  };
}

export class DriveStorage implements Storage {
  constructor(
    private readonly folderId: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly headers: HeadersProvider = driveHeaders(),
  ) {}

  async save(kind: FileKind, name: string, bytes: Buffer, mimeType: string): Promise<string> {
    const boundary = `leave-${randomUUID()}`;
    const metadata = JSON.stringify({
      name: safeName(name),
      mimeType,
      parents: [this.folderId],
      appProperties: { kind },
    });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
      bytes,
      Buffer.from(`\r\n--${boundary}--`),
    ]);
    const response = await this.fetcher(
      `${DRIVE_UPLOAD}?uploadType=multipart&fields=id&supportsAllDrives=true`,
      {
        method: 'POST',
        headers: { ...(await this.headers()), 'Content-Type': `multipart/related; boundary="${boundary}"` },
        body: new Uint8Array(body),
      },
    );
    if (!response.ok) {
      throw new Error(`Google Drive upload failed (HTTP ${response.status})`);
    }
    const result = (await response.json()) as { id?: unknown };
    if (typeof result.id !== 'string' || !DRIVE_ID.test(result.id)) {
      throw new Error('Google Drive upload returned an invalid file id');
    }
    return `gdrive:${result.id}`;
  }

  async read(key: string): Promise<Buffer | null> {
    const id = key.slice('gdrive:'.length);
    if (!key.startsWith('gdrive:') || !DRIVE_ID.test(id)) {
      return null;
    }
    const response = await this.fetcher(`${DRIVE_API}/${id}?alt=media&supportsAllDrives=true`, {
      headers: await this.headers(),
    });
    if (!response.ok) {
      return null;
    }
    return Buffer.from(await response.arrayBuffer());
  }
}

/** Region10's Drive through the Apps Script relay. */
export class RelayStorage implements Storage {
  constructor(private readonly client: () => RelayClient = relay) {}

  async save(kind: FileKind, name: string, bytes: Buffer, mimeType: string): Promise<string> {
    const result = await this.client().call<{ id?: unknown }>('saveFile', {
      kind,
      name: safeName(name),
      mimeType,
      base64: bytes.toString('base64'),
    });
    if (typeof result.id !== 'string' || !DRIVE_ID.test(result.id)) {
      throw new Error('The relay returned an invalid file id');
    }
    return `gdrive:${result.id}`;
  }

  async read(key: string): Promise<Buffer | null> {
    const id = key.slice('gdrive:'.length);
    if (!key.startsWith('gdrive:') || !DRIVE_ID.test(id)) {
      return null;
    }
    try {
      const result = await this.client().call<{ base64?: unknown }>('getFile', { id });
      return typeof result.base64 === 'string' ? Buffer.from(result.base64, 'base64') : null;
    } catch {
      return null;
    }
  }
}

let current: Storage | null = null;

/** The configured storage. Keys from either kind stay readable if the setting changes later. */
export function storage(): Storage {
  if (current === null) {
    const local = new LocalStorage(storageRoot);
    let drive: Storage | null = null;
    // gdrive: keys are read through the relay when it is the storage, otherwise with the Drive token.
    const getDrive = () => {
      drive ??=
        env.STORAGE_PROVIDER === 'apps_script'
          ? new RelayStorage()
          : new DriveStorage(env.GOOGLE_DRIVE_FOLDER_ID);
      return drive;
    };
    current = {
      save: (kind, name, bytes, mimeType) =>
        env.STORAGE_PROVIDER === 'local'
          ? local.save(kind, name, bytes, mimeType)
          : getDrive().save(kind, name, bytes, mimeType),
      read: (key) => (key.startsWith('gdrive:') ? getDrive().read(key) : local.read(key)),
    };
  }
  return current;
}

/** Tests swap in their own storage. */
export function setStorage(replacement: Storage | null): void {
  current = replacement;
}
