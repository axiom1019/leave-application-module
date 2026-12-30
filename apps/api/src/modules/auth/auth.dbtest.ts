/*
 * Proves the limit on sign-in codes against a real PostgreSQL database, with many guesses sent at the
 * same moment: a code never takes more than 5 tries, works once, and one address (IP) gets 20 tries.
 * Also proves that one email address gets at most 5 codes an hour, however the requests arrive.
 */
import type { Request } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CODE_MAX_ATTEMPTS, CODE_MAX_SENDS_PER_HOUR } from '@leave/shared';
import { createApp } from '../../app';
import { sha256Hex } from '../../lib/crypto';
import { prisma } from '../../lib/prisma';
import { PEOPLE, seedWorld } from '../../testing/dbFixtures';
import { sendMail } from '../notify/mail.service';
import { requestCode, verifyCode } from './auth.service';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn() }));

const email = PEOPLE.staff;
const RIGHT = '123456';
const fakeRequest = { ip: '127.0.0.1', get: () => undefined } as unknown as Request;

async function saveCode(overrides: { attempts?: number; expiresAt?: Date } = {}): Promise<string> {
  const row = await prisma.signInCode.create({
    data: {
      email,
      codeHash: sha256Hex(`${email}:${RIGHT}`),
      expiresAt: new Date(Date.now() + 10 * 60_000),
      ...overrides,
    },
  });
  return row.id;
}

const codeRow = (id: string) => prisma.signInCode.findUniqueOrThrow({ where: { id } });

/** Sends every guess at the same moment and says how many signed in. */
async function guessAtOnce(codes: string[]): Promise<number> {
  const results = await Promise.allSettled(codes.map((code) => verifyCode(email, code, fakeRequest)));
  return results.filter((result) => result.status === 'fulfilled').length;
}

const wrongCodes = (count: number) => Array.from({ length: count }, (_, i) => String(900_000 + i));

beforeEach(async () => {
  vi.mocked(sendMail).mockClear();
  await seedWorld();
});

describe('many guesses at the same moment', () => {
  it('counts at most 5 tries on one code, and the right code no longer works after them', async () => {
    const id = await saveCode();
    expect(await guessAtOnce(wrongCodes(60))).toBe(0);
    expect((await codeRow(id)).attempts).toBe(CODE_MAX_ATTEMPTS);

    expect(await guessAtOnce([RIGHT])).toBe(0);
    const after = await codeRow(id);
    expect(after.attempts).toBe(CODE_MAX_ATTEMPTS);
    expect(after.usedAt).toBeNull();
    expect(await prisma.session.count()).toBe(0);
  });

  it('gives only one try when one is left', async () => {
    const id = await saveCode({ attempts: CODE_MAX_ATTEMPTS - 1 });
    await guessAtOnce(wrongCodes(30));
    expect((await codeRow(id)).attempts).toBe(CODE_MAX_ATTEMPTS);
  });

  it('signs in once when the right code is sent many times', async () => {
    const id = await saveCode();
    expect(await guessAtOnce(Array.from({ length: 20 }, () => RIGHT))).toBe(1);
    expect(await prisma.session.count()).toBe(1);
    const { usedAt } = await codeRow(id);
    expect(Math.abs((usedAt?.getTime() ?? 0) - Date.now())).toBeLessThan(10_000);
  });

  it('still checks only 20 tries per 15 minutes from one address', async () => {
    const id = await saveCode();
    const app = createApp();
    const answers = await Promise.all(
      wrongCodes(30).map((code) => request(app).post('/api/auth/code/verify').send({ email, code })),
    );
    expect(answers.filter((answer) => answer.status === 400)).toHaveLength(20);
    expect(answers.filter((answer) => answer.status === 429)).toHaveLength(10);
    expect((await codeRow(id)).attempts).toBe(CODE_MAX_ATTEMPTS);
  });
});

describe('one guess at a time', () => {
  it('accepts the right code on the 5th try', async () => {
    await saveCode();
    for (const code of wrongCodes(CODE_MAX_ATTEMPTS - 1)) {
      expect(await guessAtOnce([code])).toBe(0);
    }
    expect(await guessAtOnce([RIGHT])).toBe(1);
  });

  it('refuses an expired code without counting a try', async () => {
    const id = await saveCode({ expiresAt: new Date(Date.now() - 1000) });
    expect(await guessAtOnce([RIGHT])).toBe(0);
    expect((await codeRow(id)).attempts).toBe(0);
  });
});

describe('requesting many codes at the same moment', () => {
  const requestAtOnce = async (address: string, count: number) => {
    const results = await Promise.allSettled(Array.from({ length: count }, () => requestCode(address)));
    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ code: 'RATE_LIMITED' });
      }
    }
    return results.filter((result) => result.status === 'fulfilled').length;
  };

  it('saves and emails at most 5 codes in an hour', async () => {
    expect(await requestAtOnce(email, 30)).toBe(CODE_MAX_SENDS_PER_HOUR);
    expect(await prisma.signInCode.count({ where: { email } })).toBe(CODE_MAX_SENDS_PER_HOUR);
    expect(sendMail).toHaveBeenCalledTimes(CODE_MAX_SENDS_PER_HOUR);
  });

  it('has the same limit for an address nobody registered, and emails nothing', async () => {
    expect(await requestAtOnce('nobody@leave.test', 30)).toBe(CODE_MAX_SENDS_PER_HOUR);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('counts each address on its own, and forgets codes older than an hour', async () => {
    await requestAtOnce(PEOPLE.hr, 5);
    await prisma.signInCode.createMany({
      data: Array.from({ length: 5 }, () => ({
        email,
        codeHash: sha256Hex('old'),
        expiresAt: new Date(),
        createdAt: new Date(Date.now() - 61 * 60_000),
      })),
    });
    expect(await requestAtOnce(email, 1)).toBe(1);
  });
});
