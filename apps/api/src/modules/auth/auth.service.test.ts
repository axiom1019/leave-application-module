/*
 * Proves the sign-in rules: the emailed-code flow (same answer for unknown addresses, 5 codes an hour,
 * only hashes stored) and Google sign-in (govmail only, registered and active only). The 5 tries and the
 * expiry are checked by the database itself: auth.dbtest.ts proves those.
 * The database, email and audit log are replaced with fakes, so these tests run without PostgreSQL.
 */
import type { Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '../../lib/crypto';
import { AppError } from '../../lib/errors';
import { sendMail } from '../notify/mail.service';
import * as queries from './auth.queries';
import { requestCode, signInWithGoogle, verifyCode } from './auth.service';
import type { EmployeeWithDivision } from './auth.types';
import type { GoogleIdentity } from './googleVerifier';

vi.mock('./auth.queries');
vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn() }));
vi.mock('../audit/audit.service', () => ({ writeAudit: vi.fn() }));
vi.mock('./session', () => ({
  startSession: vi.fn(async () => ({ token: 't', csrfToken: 'c', expiresAt: new Date() })),
}));

const db = vi.mocked(queries);
const mail = vi.mocked(sendMail);
const fakeRequest = { ip: '127.0.0.1', get: () => undefined } as unknown as Request;

function employee(overrides: Partial<EmployeeWithDivision> = {}): EmployeeWithDivision {
  return {
    id: 'emp-1',
    email: 'juan@leave.test',
    googleSubject: null,
    isActive: true,
    roles: [],
    division: { id: 'div-1', name: 'AFD', isActive: true },
    ...overrides,
  } as EmployeeWithDivision;
}

/** The code inside the last email sent. */
function lastEmailedCode(): string {
  const subject = mail.mock.calls.at(-1)?.[1] ?? '';
  return subject.slice(-6);
}

async function expectAppError(promise: Promise<unknown>, code: string): Promise<AppError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
  return error as AppError;
}

beforeEach(() => {
  vi.resetAllMocks();
  db.createCodeWithinLimit.mockResolvedValue(true);
});

describe('requesting a code', () => {
  it('gives the same answer for an unregistered address, and sends nothing', async () => {
    db.findEmployeeByEmail.mockResolvedValue(null);
    await expect(requestCode('nobody@leave.test')).resolves.toEqual({ sent: true });
    expect(mail).not.toHaveBeenCalled();
  });

  it('gives the same answer for an inactive employee, and sends nothing', async () => {
    db.findEmployeeByEmail.mockResolvedValue(employee({ isActive: false }));
    await expect(requestCode('juan@leave.test')).resolves.toEqual({ sent: true });
    expect(mail).not.toHaveBeenCalled();
  });

  it('emails a 6-digit code to an active employee and stores only its hash', async () => {
    db.findEmployeeByEmail.mockResolvedValue(employee());
    await expect(requestCode('juan@leave.test')).resolves.toEqual({ sent: true });

    const code = lastEmailedCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(mail.mock.calls[0]?.[2]).toContain(`is ${code}.`);
    const [saved, since, limit] = db.createCodeWithinLimit.mock.calls[0]!;
    expect(saved.email).toBe('juan@leave.test');
    expect(saved.codeHash).toBe(sha256Hex(`juan@leave.test:${code}`));
    expect(saved.codeHash).not.toContain(code);
    expect(saved.usedAt).toBeNull();
    expect(limit).toBe(5);
    expect((Date.now() - since.getTime()) / 60_000).toBeCloseTo(60, 1);
    const minutesLeft = (saved.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutesLeft).toBeGreaterThan(9.9);
    expect(minutesLeft).toBeLessThanOrEqual(10);
  });

  it('refuses a 6th code in an hour, registered or not', async () => {
    db.createCodeWithinLimit.mockResolvedValue(false);
    db.findEmployeeByEmail.mockResolvedValue(employee());
    const error = await expectAppError(requestCode('juan@leave.test'), 'RATE_LIMITED');
    expect(error.message).toBe('Too many codes were requested for this address. Try again in an hour.');
    db.findEmployeeByEmail.mockResolvedValue(null);
    await expectAppError(requestCode('nobody@leave.test'), 'RATE_LIMITED');
    expect(mail).not.toHaveBeenCalled();
  });
});

describe('checking a code', () => {
  const email = 'juan@leave.test';

  it('signs in with the right code, checking its hash with a limit of 5 tries', async () => {
    db.tryCode.mockResolvedValue(true);
    db.findEmployeeByEmail.mockResolvedValue(employee());
    const result = await verifyCode(email, '123456', fakeRequest);
    expect(result.employee.id).toBe('emp-1');
    expect(db.tryCode).toHaveBeenCalledWith(email, sha256Hex(`${email}:123456`), expect.any(Date), 5);
    const askedAt = db.tryCode.mock.calls[0]?.[2] as Date;
    expect(Math.abs(askedAt.getTime() - Date.now())).toBeLessThan(1000);
  });

  it('answers a wrong, expired or used-up code with the code field marked', async () => {
    db.tryCode.mockResolvedValue(false);
    const error = await expectAppError(verifyCode(email, '999999', fakeRequest), 'VALIDATION');
    expect(error.message).toBe('That code is wrong or has expired. Request a new code.');
    expect(error.fields[0]?.path).toBe('code');
    expect(db.findEmployeeByEmail).not.toHaveBeenCalled();
  });

  it('refuses a right code when HR has deactivated the person', async () => {
    db.tryCode.mockResolvedValue(true);
    db.findEmployeeByEmail.mockResolvedValue(employee({ isActive: false }));
    await expectAppError(verifyCode(email, '123456', fakeRequest), 'VALIDATION');
  });
});

describe('Google sign-in', () => {
  const identity = (overrides: Partial<GoogleIdentity> = {}): GoogleIdentity => ({
    subject: 'google-123',
    email: 'juan@dhsud.gov.ph',
    emailVerified: true,
    ...overrides,
  });
  const verifierFor = (value: GoogleIdentity) => async () => value;

  it('signs in an active govmail employee and links their Google account the first time', async () => {
    db.findEmployeeByGoogleSubject.mockResolvedValue(null);
    db.findEmployeeByEmail.mockResolvedValue(employee({ email: 'juan@dhsud.gov.ph' }));
    const result = await signInWithGoogle('token', fakeRequest, verifierFor(identity()));
    expect(result.employee.id).toBe('emp-1');
    expect(db.saveGoogleSubject).toHaveBeenCalledWith('emp-1', 'google-123');
  });

  it('refuses an address outside dhsud.gov.ph', async () => {
    const personal = identity({ email: 'juan@gmail.com' });
    const error = await expectAppError(
      signInWithGoogle('token', fakeRequest, verifierFor(personal)),
      'FORBIDDEN',
    );
    expect(error.message).toContain('@dhsud.gov.ph');
    expect(db.findEmployeeByEmail).not.toHaveBeenCalled();
  });

  it('refuses a govmail address HR has not registered', async () => {
    db.findEmployeeByGoogleSubject.mockResolvedValue(null);
    db.findEmployeeByEmail.mockResolvedValue(null);
    await expectAppError(signInWithGoogle('token', fakeRequest, verifierFor(identity())), 'FORBIDDEN');
  });

  it('refuses an inactive employee', async () => {
    db.findEmployeeByGoogleSubject.mockResolvedValue(
      employee({ isActive: false, googleSubject: 'google-123' }),
    );
    await expectAppError(signInWithGoogle('token', fakeRequest, verifierFor(identity())), 'FORBIDDEN');
  });

  it('refuses a second Google account for an address already linked to another one', async () => {
    db.findEmployeeByGoogleSubject.mockResolvedValue(null);
    db.findEmployeeByEmail.mockResolvedValue(employee({ googleSubject: 'someone-else' }));
    await expectAppError(signInWithGoogle('token', fakeRequest, verifierFor(identity())), 'FORBIDDEN');
  });

  it('refuses a token Google could not verify', async () => {
    const broken = async () => {
      throw new Error('bad signature');
    };
    await expectAppError(signInWithGoogle('token', fakeRequest, broken), 'UNAUTHENTICATED');
  });
});
