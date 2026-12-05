/*
 * Proves the API starts and answers: /api/health reports the database, an unknown address gives a 404
 * in the standard error shape, and security headers (helmet) are on. The database is faked here, so
 * these tests run without PostgreSQL.
 */
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app';
import { prisma } from '../../lib/prisma';

vi.mock('../../lib/prisma', () => ({ prisma: { $queryRaw: vi.fn() } }));
const queryRaw = vi.mocked(prisma.$queryRaw);

describe('GET /api/health', () => {
  const app = createApp();

  beforeEach(() => {
    queryRaw.mockReset();
  });

  it('says the API and database are running', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.database).toBe('ok');
    expect(response.body.app).toBe('Online Application for Leave');
  });

  it('answers 503 when the database is down', async () => {
    queryRaw.mockRejectedValue(new Error('connection refused'));
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(503);
    expect(response.body.status).toBe('degraded');
    expect(response.body.database).toBe('unavailable');
  });

  it('answers an unknown address with a 404 in the standard error shape', async () => {
    const response = await request(app).get('/api/no-such-thing');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(typeof response.body.error.requestId).toBe('string');
  });

  it('sends security headers', async () => {
    queryRaw.mockResolvedValue([]);
    const response = await request(app).get('/api/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
