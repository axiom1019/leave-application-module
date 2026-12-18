/*
 * The role split (Ace, 2026-12-18): leave officers for Regular and COS/JO staff, a DTR officer, a schedule
 * officer and a view-only viewer. People and Import staff stay with the system administrator.
 * Mirrors the GAS app's roles.test.ts.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreditsDto, EmployeeDto, Role } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { NOW, ok, seedWorld, type Client, type World } from '../../testing/dbFixtures';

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

/** The HR test account, signed in with only these roles. */
async function signedInWith(roles: Role[]): Promise<Client> {
  await prisma.employee.update({ where: { id: w.ids.hr }, data: { roles } });
  return w.api('hr');
}

const status = async (call: Promise<{ status: number }>) => (await call).status;

describe('leave officers', () => {
  it('each sees and manages only their own group of staff', async () => {
    const regular = await signedInWith(['LEAVE_REGULAR']);
    const ids = ok<CreditsDto[]>(await regular.get('/api/credits')).map((c) => c.employeeId);
    expect(ids).toContain(w.ids.staff);
    expect(ids).not.toContain(w.ids.cos);
    expect(await status(regular.get(`/api/credits/${w.ids.staff}/coc`))).toBe(200);
    expect(await status(regular.get(`/api/credits/${w.ids.cos}/coc`))).toBe(403);
    const save = (who: Client, id: string) =>
      status(who.put(`/api/credits/${id}`, { asOf: '2026-11-30', vlBalance: 10, slBalance: 8 }));
    expect(await save(regular, w.ids.staff)).toBe(200);
    expect(await save(regular, w.ids.cos)).toBe(403);

    const cos = await signedInWith(['LEAVE_COS']);
    const cosIds = ok<CreditsDto[]>(await cos.get('/api/credits')).map((c) => c.employeeId);
    expect(cosIds).toContain(w.ids.cos);
    expect(cosIds).not.toContain(w.ids.staff);
    expect(await save(cos, w.ids.staff)).toBe(403);
  });

  it('do not open the DTR, schedules or People pages', async () => {
    const regular = await signedInWith(['LEAVE_REGULAR']);
    expect(await status(regular.get(`/api/dtr/${w.ids.staff}?month=2026-11`))).toBe(403);
    expect(await status(regular.get('/api/attendance/uploads'))).toBe(403);
    expect(await status(regular.put('/api/schedules', {}))).toBe(403);
    expect(await status(regular.post('/api/employees', {}))).toBe(403);
    expect(await status(regular.post('/api/import/staff', { apply: false, rows: [] }))).toBe(403);
  });
});

describe('DTR officer', () => {
  it("sees anyone's DTR and the summary, but not leave or schedules", async () => {
    const dtr = await signedInWith(['DTR']);
    expect(await status(dtr.get(`/api/dtr/${w.ids.cos}?month=2026-11`))).toBe(200);
    expect(await status(dtr.get('/api/attendance/summary?month=2026-11'))).toBe(200);
    expect(await status(dtr.get('/api/applications'))).toBe(403);
    expect(await status(dtr.get('/api/credits'))).toBe(403);
    expect(await status(dtr.post('/api/holidays', {}))).toBe(403);
  });
});

describe('schedule officer', () => {
  it('sets schedules, memos and holidays, and nothing else', async () => {
    const sched = await signedInWith(['SCHEDULES']);
    expect(await status(sched.get('/api/schedules?week=2026-11-30'))).toBe(200);
    expect(await status(sched.get('/api/schedules/office-hours'))).toBe(200);
    expect(await status(sched.post('/api/holidays', {}))).toBe(400);
    expect(await status(sched.get(`/api/dtr/${w.ids.staff}?month=2026-11`))).toBe(403);
    expect(await status(sched.get('/api/credits'))).toBe(403);
  });
});

describe('viewer', () => {
  it('sees every office page but no emails or salaries, and cannot change anything', async () => {
    const viewer = await signedInWith(['VIEWER']);
    const people = ok<EmployeeDto[]>(await viewer.get('/api/employees'));
    expect(people.length).toBeGreaterThan(3);
    expect(people.every((p) => p.email === '' && p.salary === '')).toBe(true);
    expect(await status(viewer.get('/api/credits'))).toBe(200);
    expect(await status(viewer.get('/api/applications'))).toBe(200);
    expect(await status(viewer.get(`/api/dtr/${w.ids.staff}?month=2026-11`))).toBe(200);
    expect(await status(viewer.get('/api/schedules?week=2026-11-30'))).toBe(200);
    expect(await status(viewer.get('/api/audit?limit=5'))).toBe(200);
    expect(
      await status(
        viewer.put(`/api/credits/${w.ids.staff}`, { asOf: '2026-11-30', vlBalance: 1, slBalance: 1 }),
      ),
    ).toBe(403);
    expect(await status(viewer.post('/api/attendance/upload', {}))).toBe(403);
    expect(await status(viewer.put('/api/schedules', {}))).toBe(403);
    expect(await status(viewer.post('/api/holidays', {}))).toBe(403);
    expect(await status(viewer.post(`/api/employees/${w.ids.staff}/remove`, {}))).toBe(403);
  });
});
