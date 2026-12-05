/*
 * Proves the API starts and answers: /api/health says ok, an unknown address gives a 404 in the
 * standard error shape, and security headers (helmet) are on.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';

describe('GET /api/health', () => {
  const app = createApp();

  it('says the API is running', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.app).toBe('Online Application for Leave');
  });

  it('answers an unknown address with a 404 in the standard error shape', async () => {
    const response = await request(app).get('/api/no-such-thing');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(typeof response.body.error.requestId).toBe('string');
  });

  it('sends security headers', async () => {
    const response = await request(app).get('/api/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
