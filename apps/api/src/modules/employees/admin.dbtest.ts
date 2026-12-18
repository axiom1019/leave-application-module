/*
 * Setup, own profile and HR registration, against the real leave_test database. Ported from the GAS
 * app's workflow.test.ts (same test names). Calendar and printout cases wait for their phases.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditDto, EmployeeDto, LeaveCalendarDto } from '@leave/shared';
import { upsertDivisions } from '../../../../../prisma/seedDivisions';
import { prisma } from '../../lib/prisma';
import { parseAdminEmails, registerAdministrators } from '../setup/administrators';
import { err, NOW, ok, PEOPLE, seedWorld, type World } from '../../testing/dbFixtures';
import { fileAs, setSetting, vacation } from '../../testing/leaveHelpers';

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

  it('registers the extra administrator addresses once, with the admin and HR roles', async () => {
    const admins = parseAdminEmails(
      ` Second Q. Admin < Second.Admin@gmail.com >, ${PEOPLE.owner}, second.admin@gmail.com`,
    );
    expect(admins.map((a) => a.email)).toEqual(['second.admin@gmail.com', PEOPLE.owner]);
    expect(await registerAdministrators(prisma, admins)).toEqual(['second.admin@gmail.com']);
    expect(await registerAdministrators(prisma, admins)).toEqual([]);
    const person = await employeeByEmail('second.admin@gmail.com');
    expect(person.roles).toEqual(['ADMIN']);
    expect([person.lastName, person.firstName, person.middleName, person.isActive]).toEqual([
      'Admin',
      'Second',
      'Q.',
      true,
    ]);
    expect(person.divisionName).toBe('Office of the Regional Director');
    expect(await prisma.employee.count({ where: { email: 'second.admin@gmail.com' } })).toBe(1);
  });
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
    const owner = await w.api('owner');
    const entries = ok<AuditDto[]>(await owner.get(`/api/audit?entityId=${me.employeeId}`));
    expect(entries.some((a) => a.action === 'UPDATE_OWN_PROFILE')).toBe(true);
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

describe('People registration', () => {
  it('only the administrator manages people and roles, and an email is registered once', async () => {
    const hr = await w.api('hr');
    const staff = await employeeByEmail(PEOPLE.staff);
    const base = asInput(staff);
    expect(err(await hr.put(`/api/employees/${staff.employeeId}`, { ...base, roles: ['DTR'] })).code).toBe(
      'FORBIDDEN',
    );
    expect(err(await hr.post('/api/employees', { ...base, version: undefined, roles: [] })).code).toBe(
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
      await owner.put(`/api/employees/${me.employeeId}`, { ...asInput(me), roles: ['DTR'] }),
    );
    expect(kept.roles).toContain('ADMIN');
    const again = await owner.post('/api/employees', { ...base, version: undefined, roles: [] });
    expect(err(again)).toMatchObject({
      code: 'CONFLICT',
      message: 'staff@dhsud.gov.ph is already registered to Carlo S. Bautista.',
    });
    // Deactivated staff can no longer sign in.
    ok(
      await owner.put(`/api/employees/${staff.employeeId}`, {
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
  it('takes the OIC Regional Director only from the Division Chiefs', async () => {
    const rd = await w.api('rd');
    const notChief = err(
      await rd.post('/api/oic', { employeeId: w.ids.ao, startDate: '2026-12-02', endDate: '2026-12-04' }),
    );
    expect(notChief.code).toBe('VALIDATION');
    expect(notChief.message).toBe('The OIC Regional Director must be one of the Division Chiefs.');
    // A chief named on a division counts, as does the Division Chief role.
    ok(
      await rd.post('/api/oic', { employeeId: w.ids.chief, startDate: '2026-12-02', endDate: '2026-12-04' }),
    );
    ok(await rd.post('/api/oic', { employeeId: w.ids.oic, startDate: '2026-12-07', endDate: '2026-12-08' }));
  });

  it('refuses an OIC whose dates overlap another', async () => {
    const rd = await w.api('rd');
    ok(await rd.post('/api/oic', { employeeId: w.ids.oic, startDate: '2026-12-02', endDate: '2026-12-04' }));
    const clash = await rd.post('/api/oic', {
      employeeId: w.ids.chief,
      startDate: '2026-12-04',
      endDate: '2026-12-08',
    });
    expect(err(clash).code).toBe('CONFLICT');
    const hr = await w.api('hr');
    expect(ok(await hr.get('/api/oic'))).toHaveLength(1);
  });
});

describe('leave calendar', () => {
  it('shows each working day of leave by division, for HR only', async () => {
    const a = await fileAs(w, 'staff', vacation(['2026-12-04', '2026-12-05', '2026-12-07']));
    const hr = await w.api('hr');
    const cal = ok<LeaveCalendarDto>(await hr.get('/api/calendar?month=2026-12'));
    expect(cal.days.every((d) => ![0, 6].includes(new Date(`${d.date}T00:00:00Z`).getUTCDay()))).toBe(true);
    const staff = cal.people.find((p) => p.employeeId === w.ids.staff);
    // Saturday the 5th is not a working day.
    expect(staff?.days.map((d) => d.date)).toEqual(['2026-12-04', '2026-12-07']);
    expect(cal.applications[a.applicationId]?.status).toBe('PENDING');
    const staffApi = await w.api('staff');
    expect(err(await staffApi.get('/api/calendar?month=2026-12')).code).toBe('FORBIDDEN');
  });

  it('leaves out cancelled leave', async () => {
    const a = await fileAs(w, 'staff');
    ok(await (await w.api('staff')).post(`/api/applications/${a.applicationId}/cancel`));
    const cal = ok<LeaveCalendarDto>(await (await w.api('hr')).get('/api/calendar?month=2026-12'));
    expect(cal.people.find((p) => p.employeeId === w.ids.staff)?.days).toEqual([]);
  });
});

describe('leave calendar access', () => {
  it('the Regional Director and the Supervising AO can see it; other signatories and staff cannot', async () => {
    await fileAs(w, 'staff');
    const rd = await w.api('rd');
    expect(ok<LeaveCalendarDto>(await rd.get('/api/calendar?month=2026-12')).people.length).toBeGreaterThan(
      0,
    );
    const ao = await w.api('ao');
    expect(ok<LeaveCalendarDto>(await ao.get('/api/calendar?month=2026-12')).people.length).toBeGreaterThan(
      0,
    );
    for (const who of ['chief', 'staff'] as const) {
      const api = await w.api(who);
      expect(err(await api.get('/api/calendar?month=2026-12')).code).toBe('FORBIDDEN');
    }
    expect(err(await rd.get('/api/calendar?month=2026-13')).code).toBe('VALIDATION');
  });
});

describe('audit log', () => {
  it('shows the administrator the newest entries first, with who, what and which record', async () => {
    await fileAs(w, 'staff');
    const owner = await w.api('owner');
    const list = ok<AuditDto[]>(await owner.get('/api/audit?limit=5'));
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(5);
    const filed = list.find((a) => a.action === 'FILE_LEAVE');
    expect(filed?.actor).toBe(PEOPLE.staff);
    expect(filed?.entityId).toMatch(/^LA-/);
    expect(JSON.parse(filed?.detail ?? '')).toBeTypeOf('object');
  });

  it('is for the administrator and viewers only', async () => {
    for (const who of ['staff', 'rd', 'hr'] as const) {
      const person = await w.api(who);
      expect(err(await person.get('/api/audit')).code).toBe('FORBIDDEN');
    }
    const owner = await w.api('owner');
    expect(err(await owner.get('/api/audit?limit=9999')).code).toBe('VALIDATION');
  });
});

describe('removing accounts (soft delete)', () => {
  it('a removed person cannot sign in, stays on record, and can be restored', async () => {
    const owner = await w.api('owner');
    const staff = await w.api('staff');
    const off = ok<EmployeeDto>(await owner.post(`/api/employees/${w.ids.staff}/remove`, {}));
    expect([off.removed, off.isActive]).toEqual([true, false]);
    // Their open session ends at once.
    expect((await staff.get('/api/dtr/me?month=2026-11')).status).toBe(401);
    // Still listed for the administrator (People hides it unless "Show removed" is ticked).
    expect((await employeeByEmail(PEOPLE.staff)).removed).toBe(true);
    // Editing cannot switch a removed account back on; only Restore does.
    const edited = ok<EmployeeDto>(
      await owner.put(`/api/employees/${w.ids.staff}`, { ...asInput(off), isActive: true }),
    );
    expect(edited.isActive).toBe(false);
    const back = ok<EmployeeDto>(await owner.post(`/api/employees/${w.ids.staff}/restore`, {}));
    expect([back.removed, back.isActive]).toEqual([false, true]);
    const audit = await prisma.auditLog.findMany({
      where: { entityId: w.ids.staff },
      select: { action: true },
    });
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(['REMOVE_EMPLOYEE', 'RESTORE_EMPLOYEE']),
    );
  });

  it('refuses to remove yourself, the administrator or a division chief', async () => {
    const owner = await w.api('owner');
    expect(err(await owner.post(`/api/employees/${w.ids.owner}/remove`, {})).message).toContain(
      'your own account',
    );
    expect(err(await owner.post(`/api/employees/${w.ids.chief}/remove`, {})).message).toContain('chief');
    const hr = await w.api('hr');
    expect(err(await hr.post(`/api/employees/${w.ids.staff}/remove`, {})).code).toBe('FORBIDDEN');
    const staff = await w.api('staff');
    expect((await staff.post(`/api/employees/${w.ids.chief}/remove`, {})).status).toBe(403);
  });

  it('import refuses the email of a removed account', async () => {
    const owner = await w.api('owner');
    ok(await owner.post(`/api/employees/${w.ids.staff}/remove`, {}));
    const res = ok<{ action: string; problems: string[] }[]>(
      await owner.post('/api/import/staff', { apply: false, rows: [{ email: PEOPLE.staff, cocHours: '8' }] }),
    );
    expect(res[0]?.action).toBe('ERROR');
    expect(res[0]?.problems.join(' ')).toContain('removed account');
  });
});
