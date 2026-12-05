/*
 * Importing a GAS app export (testdata/gas-export.sample.json, made by the GAS app's own export from its
 * test seed data) into the real leave_test database: the counts, that a second run gives the same
 * counts and changes nothing, that bad rows are skipped with a reason, and the admin page's route.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type World } from '../../testing/dbFixtures';
import { importGasExport, type ImportReport } from './gasImport.service';

vi.mock('../notify/mail.service', () => ({ sendMail: vi.fn(async () => undefined) }));

const sample = () =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, 'testdata/gas-export.sample.json'), 'utf8')) as {
    tables: Record<string, Record<string, string>[]>;
  };
const by = { actorId: null, actorEmail: 'import:gas (test)', requestId: 'test' };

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

const tableCounts = async () => ({
  employees: await prisma.employee.count(),
  divisions: await prisma.division.count(),
  applications: await prisma.application.count(),
  steps: await prisma.applicationStep.count(),
  signatures: await prisma.signature.count(),
  audit: await prisma.auditLog.count({ where: { action: { not: 'IMPORT_GAS' } } }),
});

describe('import from the GAS app', () => {
  it('imports every tab, and a second run gives the same counts and changes nothing', async () => {
    const first: ImportReport = await importGasExport(sample(), by);
    expect(first.skipped).toEqual([]);
    expect(first.counts).toMatchObject({
      Divisions: 8,
      Employees: 8,
      Applications: 5,
      Signatures: 4,
      OicAssignments: 1,
      Holidays: 1,
      LeaveCredits: 1,
      CocEntries: 1,
      ScheduleChanges: 1,
      Tardiness: 1,
      Settings: 9,
      AuditLog: 27,
    });
    const after = await tableCounts();
    const second = await importGasExport(sample(), by);
    expect(second.counts).toEqual(first.counts);
    expect(await tableCounts()).toEqual(after);

    // The same people as the seed (matched by email) keep their ids; the application points at them.
    const app = await prisma.application.findUniqueOrThrow({
      where: { id: 'LA-2026-0001' },
      include: { steps: true },
    });
    expect(app.applicantId).toBe(w.ids.staff);
    expect(app.status).toBe('APPROVED');
    expect(app.steps).toHaveLength(3);
    const certified = await prisma.signature.findFirstOrThrow({
      where: { applicationId: 'LA-2026-0001', decision: 'CERTIFIED' },
    });
    expect(certified.vlBalance).toBe('13');
    // The next application number follows the imported ones.
    expect((await prisma.applicationCounter.findUniqueOrThrow({ where: { year: 2026 } })).lastValue).toBe(5);
  });

  it('skips rows that fail their checks and says why', async () => {
    const file = sample();
    const employees = file.tables.Employees ?? [];
    employees.push({ ...employees[1], employee_id: 'not-an-id', email: 'x@dhsud.gov.ph' } as Record<
      string,
      string
    >);
    file.tables.Applications?.push({
      ...(file.tables.Applications[0] as Record<string, string>),
      application_id: 'LA-2026-0099',
      applicant_id: '00000000-0000-4000-8000-0000000000ff',
    });
    const report = await importGasExport(file, by);
    expect(report.skipped).toEqual([
      { table: 'Employees', id: 'not-an-id', reason: 'employee_id: not a valid id' },
      { table: 'Applications', id: 'LA-2026-0099', reason: 'applicant_id: not in the file' },
    ]);
    expect(report.counts.Employees).toBe(8);
  });

  it('refuses a file that is not a GAS export, and the page is for the administrator only', async () => {
    await expect(importGasExport({ hello: 1 }, by)).rejects.toThrow('not a GAS leave app export');
    const hr = await w.api('hr');
    expect(err(await hr.post('/api/admin/import-gas', sample())).code).toBe('FORBIDDEN');
    const owner = await w.api('owner');
    const report = ok<ImportReport>(await owner.post('/api/admin/import-gas', sample()));
    expect(report.counts.Applications).toBe(5);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'IMPORT_GAS' } });
    expect(log.actorId).toBe(w.ids.owner);
  });
});
