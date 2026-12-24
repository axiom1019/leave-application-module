/*
 * 201 files: who may open one, what staff may change on their own, the service record rules, scanned
 * papers, and that the audit log (which the viewer reads) never repeats anything from a file.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_PERSONAL,
  MAX_DOCUMENT_BYTES,
  type RecordDto,
  type RecordSummaryDto,
  type Role,
} from '@leave/shared';
import { prisma } from '../../lib/prisma';
import { err, NOW, ok, seedWorld, type Client, type World } from '../../testing/dbFixtures';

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

async function signedInWith(roles: Role[]): Promise<Client> {
  await prisma.employee.update({ where: { id: w.ids.hr }, data: { roles } });
  return w.api('hr');
}
const officer = () => signedInWith(['RECORDS']);
const status = async (call: Promise<{ status: number }>) => (await call).status;
const url = (path = '') => `/api/records/${w.ids.staff}${path}`;

const PERSONAL = { ...EMPTY_PERSONAL, birthDate: '1990-05-04', civilStatus: 'SINGLE', tin: '000-111-222' };
const ENTRY = {
  dateFrom: '2020-01-06',
  dateTo: '',
  position: 'Engineer I',
  status: 'PERMANENT',
  salary: 'SG 12-1',
  station: 'TSD',
  remarks: '',
};
const PDF = Buffer.from('%PDF-1.4 sample');
const paper = (bytes: Buffer, kind = 'DISCIPLINARY') => ({
  kind,
  title: 'Secret title',
  documentDate: '2026-01-05',
  base64: bytes.toString('base64'),
});

describe('who may open a 201 file', () => {
  it('only the 201 file officer and the administrator open the list and other people', async () => {
    for (const roles of [
      [],
      ['LEAVE_REGULAR', 'LEAVE_COS', 'DTR', 'SCHEDULES'],
      ['VIEWER'],
      ['DIVISION_CHIEF', 'SUPERVISING_AO', 'CAO', 'REGIONAL_DIRECTOR'],
    ] as Role[][]) {
      const api = await signedInWith(roles);
      expect(await status(api.get('/api/records'))).toBe(403);
      expect(await status(api.get(url()))).toBe(403);
      expect(await status(api.put(url('/personal'), PERSONAL))).toBe(403);
      expect(await status(api.post(url('/service'), ENTRY))).toBe(403);
      expect(await status(api.post(url('/documents'), paper(PDF)))).toBe(403);
    }
    expect(await status((await officer()).get(url()))).toBe(200);
    expect(await status((await w.api('owner')).get('/api/records'))).toBe(200);
  });

  it('everyone opens their own, and staff change only their personal details', async () => {
    const staff = await w.api('staff');
    expect(ok<RecordDto>(await staff.get('/api/records/me')).employeeId).toBe(w.ids.staff);
    expect(await status(staff.put('/api/records/me/personal', PERSONAL))).toBe(204);
    expect(ok<RecordDto>(await staff.get('/api/records/me')).personal).toEqual({ ...PERSONAL, version: 1 });
    // Their own id does not open the officer's routes either.
    expect(await status(staff.post(url('/service'), ENTRY))).toBe(403);

    await prisma.setting.update({ where: { key: 'profileSelfEdit' }, data: { value: false } });
    expect(await status(staff.put('/api/records/me/personal', { ...PERSONAL, version: 1 }))).toBe(403);
  });
});

describe('personal details', () => {
  it('refuses a stale save and a date of birth that is not in the past', async () => {
    const api = await officer();
    expect(await status(api.put(url('/personal'), PERSONAL))).toBe(204);
    expect(err(await api.put(url('/personal'), PERSONAL)).code).toBe('STALE_VERSION');
    const future = { ...PERSONAL, version: 1, birthDate: '2026-12-02' };
    expect(err(await api.put(url('/personal'), future)).fields?.[0]?.path).toBe('birthDate');
  });
});

describe('service record', () => {
  it('keeps one line up to the present, and corrects and removes lines', async () => {
    const api = await officer();
    expect(await status(api.post(url('/service'), ENTRY))).toBe(204);
    const next = { ...ENTRY, dateFrom: '2024-02-01', position: 'Engineer II' };
    expect(err(await api.post(url('/service'), next)).message).toContain('has no end date yet');

    const first = ok<RecordDto>(await api.get(url())).service[0]!;
    expect(await status(api.put(url(`/service/${first.entryId}`), { ...ENTRY, dateTo: '2024-01-31' }))).toBe(
      204,
    );
    expect(await status(api.post(url('/service'), next))).toBe(204);
    expect(err(await api.post(url('/service'), next)).code).toBe('VALIDATION');
    expect(ok<RecordDto>(await api.get(url())).service.map((e) => [e.position, e.dateTo])).toEqual([
      ['Engineer II', ''],
      ['Engineer I', '2024-01-31'],
    ]);

    // A line can only be reached through the person it belongs to.
    const other = `/api/records/${w.ids.cos}/service/${first.entryId}`;
    expect(await status(api.del(other))).toBe(404);
    expect(await status(api.put(other, ENTRY))).toBe(404);
    expect(await status(api.del(url(`/service/${first.entryId}`)))).toBe(204);
    expect(ok<RecordDto>(await api.get(url())).service).toHaveLength(1);
  });

  it('refuses an end date before the start', async () => {
    const api = await officer();
    const bad = await api.post(url('/service'), { ...ENTRY, dateTo: '2019-12-31' });
    expect(err(bad).fields?.[0]?.path).toBe('dateTo');
  });
});

describe('eligibility', () => {
  it('adds, corrects and removes one, and refuses it twice', async () => {
    const api = await officer();
    const input = {
      title: 'Career Service Professional',
      rating: '82.5',
      examDate: '2015-04-18',
      examPlace: 'Cagayan de Oro City',
      licenseNumber: '',
      validUntil: '',
    };
    expect(await status(api.post(url('/eligibilities'), input))).toBe(204);
    expect(err(await api.post(url('/eligibilities'), input)).code).toBe('CONFLICT');
    const { eligibilityId } = ok<RecordDto>(await api.get(url())).eligibilities[0]!;
    expect(await status(api.put(url(`/eligibilities/${eligibilityId}`), { ...input, rating: '83' }))).toBe(
      204,
    );
    expect(ok<RecordDto>(await api.get(url())).eligibilities).toEqual([
      { ...input, rating: '83', eligibilityId },
    ]);
    expect(await status(api.del(url(`/eligibilities/${eligibilityId}`)))).toBe(204);
    expect(ok<RecordDto>(await api.get(url())).eligibilities).toEqual([]);
  });
});

describe('scanned papers', () => {
  it('gives the file to its owner and the officer only, and hides a removed one', async () => {
    const api = await officer();
    expect(await status(api.post(url('/documents'), paper(PDF, 'APPOINTMENT')))).toBe(204);
    const record = ok<RecordDto>(await api.get(url()));
    expect(record.missing).not.toContain('APPOINTMENT');
    const file = `/api/records/documents/${record.documents[0]!.documentId}/file`;

    const own = await (await w.api('staff')).get(file);
    expect(own.status).toBe(200);
    expect(own.headers['content-type']).toBe('application/pdf');
    expect(own.headers['cache-control']).toBe('no-store');
    expect(Buffer.from(own.body as Buffer).equals(PDF)).toBe(true);
    expect(await status(api.get(file))).toBe(200);
    expect(await status((await w.api('cos')).get(file))).toBe(404);
    expect(await status((await w.api('staff')).del(file.replace('/file', '')))).toBe(403);

    const row = ok<RecordSummaryDto[]>(await api.get('/api/records')).find(
      (r) => r.employeeId === w.ids.staff,
    );
    expect(row).toMatchObject({ documentCount: 1, missingCount: 9 });
    expect(await status(api.del(file.replace('/file', '')))).toBe(204);
    expect(await status((await w.api('staff')).get(file))).toBe(404);
  });

  it('takes a file up to 10 MB, and refuses bigger ones and other kinds of file', async () => {
    const api = await officer();
    const sized = (size: number) => Buffer.concat([PDF, Buffer.alloc(size - PDF.length)]);
    expect(await status(api.post(url('/documents'), paper(sized(MAX_DOCUMENT_BYTES))))).toBe(204);
    expect(await status(api.post(url('/documents'), paper(sized(MAX_DOCUMENT_BYTES + 1))))).toBe(400);
    const html = await api.post(url('/documents'), paper(Buffer.from('<html>hello</html>')));
    expect(err(html).message).toContain('PDF, PNG or JPEG');
  });
});

describe('audit log', () => {
  it('records opening and changing a file, without repeating what is in it', async () => {
    const api = await officer();
    await api.put(url('/personal'), PERSONAL);
    await api.post(url('/service'), ENTRY);
    await api.post(url('/documents'), paper(PDF));
    await api.get(url());
    const rows = await prisma.auditLog.findMany({ where: { entityId: w.ids.staff } });
    expect(rows.map((r) => r.action).sort()).toEqual([
      'ADD_201_DOCUMENT',
      'ADD_201_SERVICE',
      'SAVE_201_PERSONAL',
      'VIEW_201_FILE',
    ]);
    const text = JSON.stringify(rows.map((r) => r.detail));
    expect(text).toContain('birthDate');
    for (const secret of ['1990', '000-111-222', 'Engineer', 'DISCIPLINARY', 'Secret title']) {
      expect(text).not.toContain(secret);
    }
  });
});
