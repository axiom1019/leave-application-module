/*
 * Storage: the local folder keeps files inside itself, and Google Drive uploads and reads through a
 * faked fetch (no network, no token).
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { DriveStorage, LocalStorage, resolveInside } from './storage.service';

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('LocalStorage', () => {
  it('saves and reads back, and refuses keys outside its folder', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'leave-storage-'));
    dirs.push(root);
    const store = new LocalStorage(root);
    const key = await store.save('pdf', '../../evil name.pdf', Buffer.from('hello'));
    expect(key).toMatch(/^pdf\/[0-9a-f-]+-\.\._\.\._evil name\.pdf$/);
    expect((await store.read(key))?.toString()).toBe('hello');
    expect(await store.read('pdf/missing.pdf')).toBeNull();
    expect(() => resolveInside(root, '../outside')).toThrow('outside');
  });
});

describe('DriveStorage', () => {
  it('uploads into the folder and reads by id', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
      if (String(url).includes('/upload/')) {
        return new Response(JSON.stringify({ id: 'abc_123' }), { status: 200 });
      }
      return new Response('bytes', { status: 200 });
    });
    const drive = new DriveStorage('folder1', fetcher as typeof fetch, async () => ({
      Authorization: 'Bearer t',
    }));
    const key = await drive.save('signature', 'signature-1.png', Buffer.from('png'), 'image/png');
    expect(key).toBe('gdrive:abc_123');
    const body = Buffer.from(fetcher.mock.calls[0]?.[1]?.body as Uint8Array).toString();
    expect(body).toContain('"parents":["folder1"]');
    expect((await drive.read(key))?.toString()).toBe('bytes');
    expect(await drive.read('gdrive:../x')).toBeNull();
  });
});
