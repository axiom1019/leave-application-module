/*
 * Proves that GET /api/audit filters by record, and answers a malformed search with a clear 400 instead
 * of a server error.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { err, ok, seedWorld, type Client } from '../../testing/dbFixtures';
import { prisma } from '../../lib/prisma';

let admin: Client;

beforeAll(async () => {
  const world = await seedWorld();
  admin = await world.api('owner');
  await prisma.auditLog.createMany({
    data: ['LA-1', 'LA-2'].map((entityId) => ({
      actorEmail: 'made.up@leave.test',
      action: 'FILE_LEAVE',
      entityId,
      requestId: 'test',
    })),
  });
});

describe('searching the audit log', () => {
  it('finds the entries about one record', async () => {
    const rows = ok<{ entityId: string }[]>(await admin.get('/api/audit?entityId=LA-1'));
    expect(rows.map((row) => row.entityId)).toEqual(['LA-1']);
    expect(ok(await admin.get('/api/audit?entityId=no-such-record'))).toEqual([]);
  });

  it.each(['%00', 'LA-1%00', '%00LA-1'])(
    'refuses a null character (%s) with a clear message',
    async (text) => {
      const response = await admin.get(`/api/audit?entityId=${text}`);
      expect(response.status).toBe(400);
      expect(err(response)).toMatchObject({
        code: 'VALIDATION',
        fields: [{ path: 'entityId', message: 'The record number has a character that is not allowed.' }],
      });
    },
  );

  it.each([
    'entityId=LA-1&entityId=LA-2',
    `entityId=${'x'.repeat(65)}`,
    'limit=',
    'limit=0',
    'limit=501',
    'limit=1.5',
    'limit=abc',
    'limit=1e999',
    'limit=1&limit=2',
  ])('refuses %s', async (query) => {
    expect((await admin.get(`/api/audit?${query}`)).status).toBe(400);
  });

  it.each([
    'entityId=%ED%A0%80',
    'entityId=%',
    'entityId=%27%3B--',
    'entityId=',
    'entityId[a]=1',
    'limit=0x10',
  ])('has no server error for %s', async (query) => {
    expect((await admin.get(`/api/audit?${query}`)).status).toBeLessThan(500);
  });
});
