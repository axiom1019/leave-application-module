/*
 * The biometric upload against the real leave_test database: preview, linking AC-Nos. to people,
 * saving, and uploading the same days again. Names in the rows are made up.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttendanceUploadDto, AttendanceUploadResult } from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';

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

const row = (
  acNo: string,
  name: string,
  date: string,
  part: 'AM' | 'PM',
  clockIn: string,
  clockOut: string,
) => ({
  acNo,
  name,
  date,
  part,
  clockIn,
  clockOut,
});

/** The name as the device would show it, from the fixture person (e.g. "CARLO X. BAUTISTA"). */
async function nameOf(who: 'staff' | 'cos') {
  const p = await prisma.employee.findUniqueOrThrow({ where: { id: w.ids[who] } });
  return `${p.firstName} X. ${p.lastName}`.toUpperCase();
}

describe('biometric upload', () => {
  it('previews without saving, suggests people by name, and saves what HR confirms', async () => {
    const hr = await w.api('hr');
    const staffName = await nameOf('staff');
    const rows = [
      row('4', staffName, '2026-11-27', 'AM', '07:40', '12:05'),
      row('4', staffName, '2026-11-27', 'PM', '12:42', '17:03'),
      row('9', 'NOBODY WE KNOW', '2026-11-27', 'AM', '08:00', ''),
    ];
    const preview = ok<AttendanceUploadResult>(
      await hr.post('/api/attendance/upload', { apply: false, fileName: 'Nov-27.xls', rows }),
    );
    expect(preview.saved).toBe(false);
    expect(preview.people.map((p) => [p.acNo, p.match, p.employeeId])).toEqual([
      ['4', 'SUGGESTED', w.ids.staff],
      ['9', 'NONE', null],
    ]);
    expect(await prisma.attendanceDay.count()).toBe(0);

    // HR confirms the suggestion (the page sends every dropdown) and leaves 9 unlinked.
    const links = [
      { acNo: '4', employeeId: w.ids.staff },
      { acNo: '9', employeeId: null },
    ];
    const saved = ok<AttendanceUploadResult>(
      await hr.post('/api/attendance/upload', { apply: true, fileName: 'Nov-27.xls', rows, links }),
    );
    expect(saved.saved).toBe(true);
    expect(saved.daysToSave).toBe(1);
    const staff = await prisma.employee.findUniqueOrThrow({ where: { id: w.ids.staff } });
    expect(staff.biometricId).toBe('4');
    const day = await prisma.attendanceDay.findFirstOrThrow({ where: { employeeId: w.ids.staff } });
    expect([day.amIn, day.amOut, day.pmIn, day.pmOut]).toEqual(['07:40', '12:05', '12:42', '17:03']);

    const uploads = ok<AttendanceUploadDto[]>(await hr.get('/api/attendance/uploads'));
    expect(uploads[0]).toMatchObject({ fileName: 'Nov-27.xls', dateFrom: '2026-11-27', people: 1, days: 1 });
    expect(await prisma.auditLog.count({ where: { action: 'UPLOAD_BIOMETRIC' } })).toBe(1);
  });

  it('adds an AC-No. nobody has as a new person from the device name, and links it', async () => {
    const admin = await w.api('owner');
    const rows = [
      row('41', 'TEBEN LUKE G. DELA CRUZ', '2026-11-27', 'AM', '07:00', '12:00'),
      row('41', 'TEBEN LUKE G. DELA CRUZ', '2026-11-27', 'PM', '12:30', '16:00'),
    ];
    const links = [{ acNo: '41', employeeId: 'NEW' }];
    const hr = await w.api('hr');
    const refused = await hr.post('/api/attendance/upload', { apply: false, fileName: 'r.xls', rows, links });
    expect(err(refused).message).toContain('Only the system administrator');
    const before = await prisma.employee.count();
    const preview = ok<AttendanceUploadResult>(
      await admin.post('/api/attendance/upload', { apply: false, fileName: 'r.xls', rows, links }),
    );
    expect(preview.people.map((p) => [p.match, p.employeeName])).toEqual([
      ['NEW', 'Teben Luke G. Dela Cruz'],
    ]);
    expect(await prisma.employee.count()).toBe(before);
    const saved = ok<AttendanceUploadResult>(
      await admin.post('/api/attendance/upload', { apply: true, fileName: 'r.xls', rows, links }),
    );
    expect(saved).toMatchObject({ saved: true, daysToSave: 1 });
    expect(saved.people[0]?.match).toBe('NEW');
    const added = await prisma.employee.findFirstOrThrow({ where: { biometricId: '41' } });
    expect(added).toMatchObject({
      firstName: 'Teben Luke',
      middleName: 'G',
      lastName: 'Dela Cruz',
      email: 'tebenluke.delacruz@placeholder.invalid',
      employmentType: 'REGULAR',
    });
    expect(await prisma.attendanceDay.count({ where: { employeeId: added.id } })).toBe(1);
    const again = ok<AttendanceUploadResult>(
      await admin.post('/api/attendance/upload', { apply: false, fileName: 'r.xls', rows }),
    );
    expect(again.people[0]?.match).toBe('LINKED');
  });

  it('matches by Biometric ID next time, and keeps punches a new file leaves blank', async () => {
    const hr = await w.api('hr');
    await prisma.employee.update({ where: { id: w.ids.staff }, data: { biometricId: '4' } });
    await hr.post('/api/attendance/upload', {
      apply: true,
      fileName: 'a.xls',
      rows: [
        row('4', 'X', '2026-11-27', 'AM', '07:40', '12:05'),
        row('4', 'X', '2026-11-27', 'PM', '12:42', ''),
      ],
    });
    const second = ok<AttendanceUploadResult>(
      await hr.post('/api/attendance/upload', {
        apply: true,
        fileName: 'b.xls',
        rows: [
          row('4', 'X', '2026-11-27', 'PM', '', '17:10'),
          row('4', 'X', '2026-11-28', 'AM', '07:55', ''),
        ],
      }),
    );
    expect(second.people[0]?.match).toBe('LINKED');
    const days = await prisma.attendanceDay.findMany({
      where: { employeeId: w.ids.staff },
      orderBy: { date: 'asc' },
    });
    expect(days.map((d) => [d.amIn, d.amOut, d.pmIn, d.pmOut])).toEqual([
      ['07:40', '12:05', '12:42', '17:10'],
      ['07:55', null, null, null],
    ]);
  });

  it('refuses one person for two AC-Nos., and a file nobody is linked to', async () => {
    const hr = await w.api('hr');
    const rows = [
      row('4', 'A', '2026-11-27', 'AM', '07:40', ''),
      row('5', 'B', '2026-11-27', 'AM', '07:41', ''),
    ];
    const both = [
      { acNo: '4', employeeId: w.ids.staff },
      { acNo: '5', employeeId: w.ids.staff },
    ];
    expect(
      err(await hr.post('/api/attendance/upload', { apply: true, fileName: 'x', rows, links: both })).code,
    ).toBe('VALIDATION');
    expect(
      err(await hr.post('/api/attendance/upload', { apply: true, fileName: 'x', rows })).message,
    ).toMatch(/nothing to save/);
  });

  it('moves a Biometric ID HR gives to someone else', async () => {
    const hr = await w.api('hr');
    await prisma.employee.update({ where: { id: w.ids.staff }, data: { biometricId: '4' } });
    await hr.post('/api/attendance/upload', {
      apply: true,
      fileName: 'x',
      rows: [row('4', 'A', '2026-11-27', 'AM', '07:40', '')],
      links: [{ acNo: '4', employeeId: w.ids.cos }],
    });
    const [staff, cos] = await Promise.all([
      prisma.employee.findUniqueOrThrow({ where: { id: w.ids.staff } }),
      prisma.employee.findUniqueOrThrow({ where: { id: w.ids.cos } }),
    ]);
    expect([staff.biometricId, cos.biometricId]).toEqual([null, '4']);
  });

  it('is for HR and the administrator only', async () => {
    const staff = await w.api('staff');
    expect(err(await staff.get('/api/attendance/uploads')).code).toBe('FORBIDDEN');
  });
});
