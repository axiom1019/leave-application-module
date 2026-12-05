/*
 * Setup, own profile and HR registration, against the real leave_test database. Ported from the GAS
 * app's workflow.test.ts (same test names). Calendar and printout cases wait for their phases.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmployeeDto } from '@leave/shared';
import { upsertDivisions } from '../../../../../prisma/seedDivisions';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, PEOPLE, seedWorld, type World } from '../../testing/dbFixtures';
import { fileAs, setSetting } from '../../testing/leaveHelpers';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

let w: World;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  w = await seedWorld();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

async function employeeByEmail(email: string): Promise<EmployeeDto> {
  const owner = await w.api('owner');
  const person = ok<EmployeeDto[]>(await owner.get('/api/employees')).find((e) => e.email === email);
  if (person === undefined) {
    throw new Error(`${email} is not registered`);
  }
  return person;
}

/** The parts of an EmployeeDto that saveEmployeeInput takes. */
function asInput(person: EmployeeDto) {
  return {
    version: person.version,
    email: person.email,
    lastName: person.lastName,
    firstName: person.firstName,
    middleName: person.middleName,
    salary: person.salary,
    divisionId: person.divisionId,
    position: person.position,
    employmentType: person.employmentType,
    roles: person.roles,
    isActive: person.isActive,
  };
}

describe('setup', () => {
  it('creates the six Region 10 divisions and the Office of the RD on setup', async () => {
    const owner = await w.api('owner');
    const codes = ok<{ code: string }[]>(await owner.get('/api/divisions')).map((d) => d.code);
    for (const code of ['ORD', 'AFD', 'HREDRD', 'HOACDD', 'ELUPDD', 'PHSD', 'LEGAL']) {
      expect(codes).toContain(code);
    }
  });

  it('creates the regional office divisions once, and running it again adds nothing', async () => {
    const owner = await w.api('owner');
    const codes = async () =>
      ok<{ code: string }[]>(await owner.get('/api/divisions'))
        .map((d) => d.code)
        .sort();
    expect(await codes()).toEqual(['AFD', 'ELUPDD', 'HOACDD', 'HREDRD', 'LEGAL', 'ORD', 'PHSD', 'TSD']);
    await upsertDivisions(prisma);
    expect(await codes()).toHaveLength(8);
  });

  it.todo(
    'registers the extra administrator addresses once, with the admin and HR roles (not needed here: the seed and the Phase 8 import register administrators)',
  );
});

describe('own profile', () => {
  it('lets staff correct their name, position and salary, but nothing HR keeps, and logs it', async () => {
    const staff = await w.api('staff');
    const me = ok(await staff.get('/api/auth/me')).me.employee as EmployeeDto;
    const input = {
      version: me.version,
      lastName: 'Bautista',
      firstName: 'Carlo',
      middleName: 'Reyes',
      position: 'Engineer III',
      salary: '51,000',
      roles: ['ADMIN'],
      divisionId: 'x',
    };
    const saved = ok<EmployeeDto>(await staff.put('/api/profile', input));
    expect(saved.position).toBe('Engineer III');
    expect(saved.middleName).toBe('Reyes');
    expect(saved.roles).toEqual([]);
    expect(saved.divisionId).toBe(me.divisionId);
    // A second save with the old version is refused.
    expect(err(await staff.put('/api/profile', input)).code).toBe('STALE_VERSION');
    // The next application prints the new details.
    expect((await fileAs(w, 'staff')).position).toBe('Engineer III');
    const logged = await prisma.auditLog.count({
      where: { entityId: me.employeeId, action: 'UPDATE_OWN_PROFILE' },
    });
    expect(logged).toBe(1);
  });

  it('refuses when the administrator switches it off', async () => {
    const owner = await w.api('owner');
    expect(ok(await owner.get('/api/settings')).profileSelfEdit).toBe(true);
    ok(await setSetting(w, { profileSelfEdit: false }));
    const staff = await w.api('staff');
    const me = ok(await staff.get('/api/auth/me')).me.employee as EmployeeDto;
    const e = err(
      await staff.put('/api/profile', { version: me.version, lastName: 'X', firstName: 'Y', position: 'Z' }),
    );
    expect(e.code).toBe('FORBIDDEN');
  });
});

describe('HR registration', () => {
  it('only an administrator can grant the HR role, and an email is registered once', async () => {
    const hr = await w.api('hr');
    const staff = await employeeByEmail(PEOPLE.staff);
    const base = asInput(staff);
    expect(err(await hr.put(`/api/employees/${staff.employeeId}`, { ...base, roles: ['HR'] })).code).toBe(
      'FORBIDDEN',
    );
    // Nobody can be made an administrator here, and an administrator keeps the role.
    const owner = await w.api('owner');
    const notAdmin = ok<EmployeeDto>(
      await owner.put(`/api/employees/${staff.employeeId}`, { ...base, roles: ['ADMIN'] }),
    );
    expect(notAdmin.roles).toEqual([]);
    const me = await employeeByEmail(PEOPLE.owner);
    const kept = ok<EmployeeDto>(
      await owner.put(`/api/employees/${me.employeeId}`, { ...asInput(me), roles: ['HR'] }),
    );
    expect(kept.roles).toContain('ADMIN');
    const again = await hr.post('/api/employees', { ...base, version: undefined, roles: [] });
    expect(err(again)).toMatchObject({
      code: 'CONFLICT',
      message: 'staff@dhsud.gov.ph is already registered to Carlo S. Bautista.',
    });
    // Deactivated staff can no longer sign in.
    ok(
      await hr.put(`/api/employees/${staff.employeeId}`, {
        ...asInput(notAdmin),
        roles: [],
        isActive: false,
      }),
    );
    const signedOut = await w.api('staff');
    expect(ok(await signedOut.get('/api/auth/me')).me).toBeNull();
  });

  it('shows the Regional Director a short staff list without email or salary', async () => {
    const rd = await w.api('rd');
    const list = ok<EmployeeDto[]>(await rd.get('/api/employees'));
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((person) => person.email === '' && person.salary === '')).toBe(true);
    const staff = await w.api('staff');
    expect(err(await staff.get('/api/employees')).code).toBe('FORBIDDEN');
  });
});

describe('OIC assignments', () => {
  it('refuses an OIC whose dates overlap another', async () => {
    const rd = await w.api('rd');
    ok(await rd.post('/api/oic', { employeeId: w.ids.oic, startDate: '2026-12-02', endDate: '2026-12-04' }));
    const clash = await rd.post('/api/oic', {
      employeeId: w.ids.ao,
      startDate: '2026-12-04',
      endDate: '2026-12-08',
    });
    expect(err(clash).code).toBe('CONFLICT');
    const hr = await w.api('hr');
    expect(ok(await hr.get('/api/oic'))).toHaveLength(1);
  });
});

describe('applicant e-signature', () => {
  it.todo(
    'lets any employee save an e-signature and prints it as the applicant signature on their form (Phase 7: specimen upload, Phase 6: printout)',
  );
});

describe('leave calendar', () => {
  it.todo('shows each working day of leave by division, for HR only (Phase 7: calendar)');
  it.todo('leaves out cancelled leave (Phase 7: calendar)');
});

describe('leave calendar access', () => {
  it.todo('the Regional Director can see it; signatories and staff cannot (Phase 7: calendar)');
});
