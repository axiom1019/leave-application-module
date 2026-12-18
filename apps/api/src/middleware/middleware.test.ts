/*
 * Proves the guards on every protected route: requireCsrf refuses a write with a missing or wrong
 * X-CSRF-Token, requireSameOrigin refuses writes from other websites, and authorize() lets only the
 * named roles through. Each test builds a tiny app with a fake signed-in person.
 */
import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Role } from '@leave/shared';
import type { AuthContext } from '../modules/auth/auth.types';
import { authorize } from './authorize';
import { requireCsrf, requireSameOrigin } from './csrf';
import { errorHandler } from './errorHandler';

function signedInAs(roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    req.auth = { sessionId: 's', csrfToken: 'right-token', employee: { roles } } as unknown as AuthContext;
    next();
  };
}

function appWith(...guards: RequestHandler[]) {
  const app = express();
  app.post('/thing', ...guards, (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/thing', ...guards, (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('requireCsrf', () => {
  const app = appWith(signedInAs([]), requireCsrf);

  it('refuses a write without the token', async () => {
    const response = await request(app).post('/thing');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('refuses a write with the wrong token', async () => {
    const response = await request(app).post('/thing').set('X-CSRF-Token', 'wrong-token');
    expect(response.status).toBe(403);
  });

  it('lets a write with the right token through', async () => {
    const response = await request(app).post('/thing').set('X-CSRF-Token', 'right-token');
    expect(response.status).toBe(200);
  });

  it('does not ask for the token on reads', async () => {
    const response = await request(app).get('/thing');
    expect(response.status).toBe(200);
  });
});

describe('requireSameOrigin', () => {
  const app = appWith(requireSameOrigin);

  it('refuses a write sent from another website', async () => {
    const response = await request(app).post('/thing').set('Origin', 'https://evil.example');
    expect(response.status).toBe(403);
  });

  it('lets a write from our own website through', async () => {
    const response = await request(app).post('/thing').set('Origin', 'http://localhost:5174');
    expect(response.status).toBe(200);
  });
});

describe('authorize', () => {
  it('lets a person with one of the roles through', async () => {
    const app = appWith(signedInAs(['DTR']), authorize('DTR', 'ADMIN'));
    const response = await request(app).get('/thing');
    expect(response.status).toBe(200);
  });

  it('refuses everyone else with "You do not have access to this."', async () => {
    const app = appWith(signedInAs(['DIVISION_CHIEF']), authorize('DTR', 'ADMIN'));
    const response = await request(app).get('/thing');
    expect(response.status).toBe(403);
    expect(response.body.error.message).toBe('You do not have access to this.');
  });

  it('refuses when nobody is signed in', async () => {
    const app = appWith(authorize('DTR'));
    const response = await request(app).get('/thing');
    expect(response.status).toBe(403);
  });
});
