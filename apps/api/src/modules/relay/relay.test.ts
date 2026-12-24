/*
 * The relay end to end without Google: the real gas-relay/src/Code.js runs in a sandbox with fake Apps
 * Script services, and the server's RelayClient talks to it through a faked fetch.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { RelayStorage } from '../storage/storage.service';
import { RelayClient, RelayError, signedBody } from './relay.client';

const SECRET = 'test-secret-that-is-long-enough-0123456789';
const CODE = readFileSync(path.resolve(import.meta.dirname, '../../../../../gas-relay/src/Code.js'), 'utf8');

function toSigned(buffer: Buffer): number[] {
  return [...buffer].map((b) => (b > 127 ? b - 256 : b));
}

/** A sandbox with just enough of Apps Script for the relay. */
function fakeAppsScript(props: Record<string, string> = { RELAY_SECRET: SECRET }) {
  const sent: unknown[] = [];
  const files = new Map<string, { bytes: number[]; mime: string; name: string; parent: string }>();
  const cache = new Map<string, string>();
  let next = 1;
  const folder = (id: string) => ({
    getId: () => id,
    createFile: (blob: { bytes: number[]; mime: string; name: string }) => {
      const fileId = `file_${String(next++).padStart(10, '0')}`;
      files.set(fileId, { ...blob, parent: id });
      return { getId: () => fileId };
    },
  });
  const sandbox = {
    console: { log: () => undefined },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props[k] ?? null,
        setProperty: (k: string, v: string) => {
          props[k] = v;
        },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cache.get(k) ?? null,
        put: (k: string, v: string) => cache.set(k, v),
      }),
    },
    Utilities: {
      computeHmacSha256Signature: (value: string, key: string) =>
        toSigned(createHmac('sha256', key).update(value, 'utf8').digest()),
      base64Decode: (text: string) => toSigned(Buffer.from(text, 'base64')),
      base64Encode: (bytes: number[]) => Buffer.from(bytes.map((b) => b & 0xff)).toString('base64'),
      newBlob: (bytes: number[], mime: string, name: string) => ({ bytes, mime, name }),
    },
    MailApp: { sendEmail: (mail: unknown) => sent.push(mail) },
    DriveApp: {
      createFolder: (name: string) => folder(`folder_${name.length}_${next++}`),
      getFolderById: (id: string) => folder(id),
      getFileById: (id: string) => {
        const file = files.get(id);
        if (!file) throw new Error('not found');
        let given = false;
        return {
          getParents: () => ({
            hasNext: () => !given,
            next: () => {
              given = true;
              return { getId: () => file.parent };
            },
          }),
          getBlob: () => ({ getContentType: () => file.mime, getBytes: () => file.bytes }),
        };
      },
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ setMimeType: () => ({ text }) }),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(CODE, sandbox);
  const run = (name: string, ...args: unknown[]) =>
    (sandbox as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!(...args);
  const fetcher = (async (_url: string, init?: RequestInit) => {
    const out = run('doPost', { postData: { contents: String(init?.body) } }) as { text: string };
    return new Response(out.text, { status: 200 });
  }) as unknown as typeof fetch;
  return { sent, files, props, run, fetcher };
}

const clientFor = (fake: ReturnType<typeof fakeAppsScript>, secret = SECRET, now?: () => number) =>
  new RelayClient({ url: 'https://script.google.com/macros/s/x/exec', secret, fetcher: fake.fetcher, now });

describe('Apps Script relay', () => {
  it('sends a plain-text email as region10', async () => {
    const fake = fakeAppsScript();
    await clientFor(fake).call('sendMail', { to: 'staff@example.com', subject: 'Code: 1', text: 'Hello' });
    expect(fake.sent).toEqual([
      { to: 'staff@example.com', subject: 'Code: 1', body: 'Hello', name: 'DHSUD Region 10 Leave' },
    ]);
  });

  it('refuses a wrong secret, a stale time and a repeated request', async () => {
    const fake = fakeAppsScript();
    await expect(
      clientFor(fake, 'another-secret-that-is-long-enough-000000').call('health'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const sixMinutesAgo = () => Date.now() - 6 * 60 * 1000;
    await expect(clientFor(fake, SECRET, sixMinutesAgo).call('health')).rejects.toMatchObject({
      code: 'STALE',
    });

    const body = signedBody(SECRET, { action: 'health' }, Date.now());
    const first = fake.run('doPost', { postData: { contents: body } }) as { text: string };
    const again = fake.run('doPost', { postData: { contents: body } }) as { text: string };
    expect(JSON.parse(first.text).ok).toBe(true);
    expect(JSON.parse(again.text).error.code).toBe('REPLAY');
    expect(fake.sent).toEqual([]);
  });

  it('refuses everything until the secret is set', async () => {
    const fake = fakeAppsScript({});
    await expect(clientFor(fake).call('health')).rejects.toMatchObject({ code: 'NOT_SET_UP' });
  });

  it('checks the email fields', async () => {
    const fake = fakeAppsScript();
    const client = clientFor(fake);
    await expect(
      client.call('sendMail', { to: 'a@x.com, b@y.com', subject: 's', text: 't' }),
    ).rejects.toBeInstanceOf(RelayError);
    await expect(client.call('sendMail', { to: 'a@x.com', subject: '', text: 't' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(fake.sent).toEqual([]);
  });

  it('saves and reads files in its own folders only, after setup()', async () => {
    const fake = fakeAppsScript();
    const store = new RelayStorage(() => clientFor(fake));
    await expect(
      store.save('pdf', 'LA-2026-0001.pdf', Buffer.from('%PDF'), 'application/pdf'),
    ).rejects.toMatchObject({
      code: 'NOT_SET_UP',
    });
    fake.run('setup');
    expect(fake.props.FOLDER_PDF).toBeTruthy();
    const key = await store.save('pdf', 'LA-2026-0001.pdf', Buffer.from('%PDF-1.7 ñ'), 'application/pdf');
    expect(key).toMatch(/^gdrive:file_\d{10}$/);
    expect((await store.read(key))?.toString()).toBe('%PDF-1.7 ñ');

    await expect(store.save('pdf', 'x.html', Buffer.from('<html>'), 'text/html')).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    const scan = await store.save('document', '201-x.pdf', Buffer.from('%PDF-1.4'), 'application/pdf');
    expect(fake.props.FOLDER_DOCUMENT).toBeTruthy();
    expect(fake.files.get(scan.slice('gdrive:'.length))?.parent).toBe(fake.props.FOLDER_DOCUMENT);
    expect((await store.read(scan))?.toString()).toBe('%PDF-1.4');

    // A file elsewhere in region10's Drive is not handed out.
    fake.files.set('file_9999999999', { bytes: [1], mime: 'image/png', name: 'x', parent: 'someone-elses' });
    expect(await store.read('gdrive:file_9999999999')).toBeNull();
    fake.props.READ_FOLDER_IDS = 'someone-elses';
    expect(await store.read('gdrive:file_9999999999')).not.toBeNull();
  });

  it('tries once more when the relay cannot be reached, but not after a refusal', async () => {
    let calls = 0;
    const flaky = (async () => {
      calls++;
      if (calls === 1) throw new TypeError('fetch failed');
      return new Response(JSON.stringify({ ok: true, app: 'leave-relay' }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new RelayClient({ url: 'https://script.google.com/x', secret: SECRET, fetcher: flaky });
    await expect(client.call('health')).resolves.toMatchObject({ app: 'leave-relay' });
    expect(calls).toBe(2);

    let refused = 0;
    const no = (async () => {
      refused++;
      return new Response(
        JSON.stringify({ ok: false, error: { code: 'FORBIDDEN', message: 'Bad signature' } }),
      );
    }) as unknown as typeof fetch;
    await expect(
      new RelayClient({ url: 'https://script.google.com/x', secret: SECRET, fetcher: no }).call('health'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(refused).toBe(1);
  });
});
