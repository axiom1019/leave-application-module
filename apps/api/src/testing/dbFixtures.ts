/*
 * Test data for the database tests, the same people as the GAS app's testing/fixtures.ts: the Region 10
 * divisions plus TSD, the signatories, HR, a govmail employee and a COS worker on a personal address.
 * seedWorld() empties leave_test and fills it again; world.api('chief') calls the API signed in as the chief.
 */
import type { Prisma, Role } from '@prisma/client';
import request from 'supertest';
import { allHolidays, DEFAULT_SETTINGS, manilaDate } from '@leave/shared';
import { upsertDivisions } from '../../../../prisma/seedDivisions';
import { createApp } from '../app';
import { randomToken, sha256Hex } from '../lib/crypto';
import { dayToDate } from '../lib/days';
import { prisma } from '../lib/prisma';

export const PEOPLE = {
  owner: 'region10@dhsud.gov.ph',
  hr: 'hr@dhsud.gov.ph',
  chief: 'chief.tsd@dhsud.gov.ph',
  ao: 'sao@dhsud.gov.ph',
  rd: 'rd@dhsud.gov.ph',
  oic: 'ard@dhsud.gov.ph',
  staff: 'staff@dhsud.gov.ph',
  cos: 'cos.worker@gmail.com',
} as const;
export type Who = keyof typeof PEOPLE;

/** Tuesday, Dec 1, 2026, 9 AM in Manila. */
export const NOW = Date.UTC(2026, 11, 1, 1);

export interface ApiError {
  code: string;
  message: string;
  fields?: { path: string; message: string }[];
}

/** Calls the API as one person. Each call returns the HTTP response. */
export interface Client {
  get(path: string): Promise<request.Response>;
  post(path: string, body?: object): Promise<request.Response>;
  put(path: string, body: object): Promise<request.Response>;
  del(path: string): Promise<request.Response>;
}

export interface World {
  ids: Record<Who, string>;
  /** TSD, the staff's division. */
  divisionId: string;
  divisionIds: Map<string, string>;
  api(who: Who): Promise<Client>;
}

/** The response body, or a thrown error naming the code and message (so a failing test says why). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests read many response shapes
export function ok<T = any>(response: request.Response): T {
  if (response.status >= 400) {
    const error = response.body?.error as ApiError | undefined;
    throw new Error(
      `${response.status} ${error?.code}: ${error?.message} ${JSON.stringify(error?.fields ?? '')}`,
    );
  }
  return response.body as T;
}

/** The error of a response that should have failed. */
export function err(response: request.Response): ApiError {
  if (response.status < 400) {
    throw new Error(`expected an error, got ${response.status}`);
  }
  return response.body.error as ApiError;
}

export async function resetDatabase(): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((table) => `"${table.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

async function signedInClient(employeeId: string): Promise<Client> {
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  await prisma.session.create({
    data: {
      employeeId,
      tokenHash: sha256Hex(token),
      csrfToken,
      expiresAt: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    },
  });
  const app = createApp();
  const cookie = `leave_sid=${token}`;
  return {
    get: (path) => request(app).get(path).set('Cookie', cookie),
    post: (path, body = {}) =>
      request(app).post(path).set('Cookie', cookie).set('X-CSRF-Token', csrfToken).send(body),
    put: (path, body) =>
      request(app).put(path).set('Cookie', cookie).set('X-CSRF-Token', csrfToken).send(body),
    del: (path) => request(app).delete(path).set('Cookie', cookie).set('X-CSRF-Token', csrfToken),
  };
}

/**
 * A fresh database with divisions, settings and the sample people. The yearly holidays are turned off
 * unless `yearlyHolidays` is set, so tests can pick any weekday.
 */
export async function seedWorld(opts: { yearlyHolidays?: boolean } = {}): Promise<World> {
  await resetDatabase();
  if (!opts.yearlyHolidays) {
    await prisma.holiday.createMany({
      data: allHolidays([], manilaDate(Date.now())).map((h) => ({
        date: dayToDate(h.date),
        name: h.name,
        removed: true,
      })),
    });
  }
  const divisionIds = await upsertDivisions(prisma);
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await prisma.setting.create({ data: { key, value: value as Prisma.InputJsonValue } });
  }
  const ord = divisionIds.get('ORD') ?? '';
  const tsd = await prisma.division.create({ data: { code: 'TSD', name: 'Technical Services Division' } });
  divisionIds.set('TSD', tsd.id);

  const add = async (
    email: string,
    lastName: string,
    firstName: string,
    position: string,
    roles: Role[],
    divisionId = tsd.id,
    employmentType: 'REGULAR' | 'COS' = 'REGULAR',
  ) => {
    const person = await prisma.employee.create({
      data: {
        email,
        lastName,
        firstName,
        middleName: 'Santos',
        divisionId,
        position,
        salary: '45,000',
        employmentType,
        roles,
      },
    });
    return person.id;
  };
  const ids: Record<Who, string> = {
    owner: await add(PEOPLE.owner, 'Administrator', 'System', 'System Administrator', ['ADMIN'], ord),
    hr: await add(
      PEOPLE.hr,
      'Reyes',
      'Hazel',
      'Administrative Officer IV',
      ['LEAVE_REGULAR', 'LEAVE_COS', 'DTR', 'SCHEDULES'],
      ord,
    ),
    chief: await add(PEOPLE.chief, 'Dela Cruz', 'Juan', 'Chief, Technical Services Division', []),
    ao: await add(PEOPLE.ao, 'Garcia', 'Ana', 'Supervising Administrative Officer', ['SUPERVISING_AO'], ord),
    rd: await add(PEOPLE.rd, 'Mendoza', 'Ramon', 'Regional Director', ['REGIONAL_DIRECTOR'], ord),
    oic: await add(PEOPLE.oic, 'Lim', 'Olivia', 'Assistant Regional Director', ['DIVISION_CHIEF'], ord),
    staff: await add(PEOPLE.staff, 'Bautista', 'Carlo', 'Engineer II', []),
    cos: await add(PEOPLE.cos, 'Torres', 'Mika', 'Project Development Assistant (COS)', [], tsd.id, 'COS'),
  };
  await prisma.division.update({ where: { id: tsd.id }, data: { chiefEmployeeId: ids.chief } });

  const clients = new Map<Who, Client>();
  return {
    ids,
    divisionId: tsd.id,
    divisionIds,
    async api(who) {
      let client = clients.get(who);
      if (client === undefined) {
        client = await signedInClient(ids[who]);
        clients.set(who, client);
      }
      return client;
    },
  };
}
