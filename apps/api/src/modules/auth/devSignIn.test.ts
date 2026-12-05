/*
 * Proves "sign in as" can never work in production: the routes don't exist there (404), and even if
 * they were added by mistake, the handler itself refuses. Also checks it does work in tests/development.
 */
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app';
import { env } from '../../config/env';
import { errorHandler } from '../../middleware/errorHandler';
import { devSignInRouter } from './devSignIn.routes';

vi.mock('../../lib/prisma', () => ({ prisma: {} }));

const originalNodeEnv = env.NODE_ENV;

afterEach(() => {
  env.NODE_ENV = originalNodeEnv;
});

describe('dev "sign in as"', () => {
  it('lists the test people outside production', async () => {
    const response = await request(createApp()).get('/api/auth/dev/people');
    expect(response.status).toBe(200);
    expect(response.body.map((person: { key: string }) => person.key)).toContain('hr');
  });

  it('is a 404 in production (the routes are not added)', async () => {
    env.NODE_ENV = 'production';
    const app = createApp();
    const people = await request(app).get('/api/auth/dev/people');
    const signIn = await request(app).post('/api/auth/dev/sign-in-as').send({ key: 'admin' });
    expect(people.status).toBe(404);
    expect(signIn.status).toBe(404);
  });

  it('refuses in production even if the routes were added by mistake', async () => {
    env.NODE_ENV = 'production';
    const app = express();
    app.use(express.json());
    app.use('/dev', devSignInRouter);
    app.use(errorHandler);
    const response = await request(app).post('/dev/sign-in-as').send({ key: 'admin' });
    expect(response.status).toBe(404);
  });
});
