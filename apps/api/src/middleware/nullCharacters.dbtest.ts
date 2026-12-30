/*
 * Proves that a null character anywhere in a request (address, search or JSON) gets a clear 400 from
 * the real app, saves nothing, and that normal text still goes through.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { err, ok, seedWorld, type Client, type World } from '../testing/dbFixtures';
import { prisma } from '../lib/prisma';

let world: World;
let admin: Client;

beforeAll(async () => {
  world = await seedWorld();
  admin = await world.api('owner');
});

describe('a null character in a request', () => {
  it('is refused in a holiday name, naming the field', async () => {
    const before = await prisma.holiday.count();
    const response = await admin.post('/api/holidays', { date: '2026-12-22', name: 'Made-up\0 day' });
    expect(response.status).toBe(400);
    expect(err(response)).toMatchObject({ code: 'VALIDATION', fields: [{ path: 'name' }] });
    expect(await prisma.holiday.count()).toBe(before);
  });

  it.each(['/api/applications/%00', '/api/applications/LA-1%00', '/api/applications?query=%00'])(
    'is refused in the address %s',
    async (path) => {
      expect((await admin.get(path)).status).toBe(400);
    },
  );

  it.each([
    [{ a: [{ b: 'x\0' }] }, 'a.0.b'],
    [{ a: { 'k\0': 1 } }, 'a'],
  ])('is found inside nested values', async (body, path) => {
    const response = await admin.post('/api/applications', body);
    expect(response.status).toBe(400);
    expect(err(response).fields?.[0]?.path).toBe(path);
  });

  it('is refused in a 201 file upload, which reads its own body', async () => {
    const response = await admin.post(`/api/records/${world.ids.staff}/documents`, { title: 'x\0' });
    expect(response.status).toBe(400);
    expect(err(response).fields).toEqual([
      { path: 'title', message: 'This has a hidden character that is not allowed.' },
    ]);
  });

  it('does not stop accents, new lines, or a written-out %00', async () => {
    ok(await admin.post('/api/holidays', { date: '2026-12-22', name: 'Araw ng Niño %00 \\0' }));
    ok(await admin.get('/api/applications?query=100%2500%0A'));
  });
});
