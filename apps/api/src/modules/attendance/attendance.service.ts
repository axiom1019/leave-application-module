/*
 * The biometric upload (HR and the administrator). The web app reads the device's report and sends
 * its rows; this checks them (apply = false: a preview, nothing saved) or saves them (apply = true).
 *
 * Each AC-No. in the file is matched to a person by their Biometric ID. An AC-No. nobody has yet gets
 * a suggestion by name; HR confirms or picks someone, and on save that becomes the person's Biometric
 * ID, so the next upload matches by itself. Rows of AC-Nos. left unlinked are skipped, and days HR
 * corrected by hand are not changed. HR can also choose "Add as new person" for an AC-No.: saving creates
 * them from the device name with a placeholder email, in ORD, and links the AC-No.
 */
import {
  fullName,
  manilaDate,
  NEW_PERSON,
  splitDeviceName,
  type AttendanceUploadDto,
  type AttendanceUploadResult,
  type BiometricPersonPreview,
  type UploadAttendanceInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';
import { daysOf, hasPunch, mergeDay, suggestPeople, type DayPunches } from './attendance.rules';

type Input = Omit<UploadAttendanceInput, 'links'> & { links: NonNullable<UploadAttendanceInput['links']> };
type Row = Input['rows'][number];

export async function uploadAttendance(actor: Actor, input: Input): Promise<AttendanceUploadResult> {
  // Adding staff is the system administrator's job (Ace, 2026-12-18).
  if (!actor.employee.roles.includes('ADMIN') && input.links.some((link) => link.employeeId === NEW_PERSON)) {
    throw new AppError(
      'FORBIDDEN',
      'Only the system administrator can add new people. Ask them to add these people, or pick who they are.',
    );
  }
  const people = await prisma.employee.findMany({
    select: { id: true, firstName: true, middleName: true, lastName: true, biometricId: true },
  });
  const byId = new Map(people.map((p) => [p.id, p]));
  const byBiometric = new Map(people.filter((p) => p.biometricId !== null).map((p) => [p.biometricId, p]));

  // The file, grouped by AC-No.
  const groups = new Map<string, { name: string; rows: Row[] }>();
  const today = manilaDate(Date.now());
  const future = input.rows.filter((row) => row.date > today).length;
  for (const row of input.rows.filter((r) => r.date <= today)) {
    const group = groups.get(row.acNo) ?? { name: row.name, rows: [] };
    group.rows.push(row);
    groups.set(row.acNo, group);
  }
  const chosen = new Map(input.links.map((l) => [l.acNo, l.employeeId]));
  const suggested = suggestPeople(
    [...groups]
      .filter(([acNo]) => !chosen.has(acNo) && !byBiometric.has(acNo))
      .map(([acNo, g]) => ({ acNo, name: g.name })),
    people,
  );

  const problems: string[] = [];
  if (future > 0) {
    problems.push(`${future} row(s) dated after today were left out (check the device's date).`);
  }
  const preview: BiometricPersonPreview[] = [];
  const toSave = new Map<string, { employeeId: string; days: Map<string, DayPunches> }>();
  const toCreate = new Map<string, { name: string; days: Map<string, DayPunches> }>();
  for (const [acNo, group] of [...groups].sort(([a], [b]) => Number(a) - Number(b) || a.localeCompare(b))) {
    let match: BiometricPersonPreview['match'] = 'NONE';
    let employeeId: string | null = null;
    if (chosen.get(acNo) === NEW_PERSON) {
      match = 'NEW';
    } else if (chosen.has(acNo)) {
      employeeId = chosen.get(acNo) ?? null;
      if (employeeId !== null && !byId.has(employeeId)) {
        problems.push(`AC-No. ${acNo}: the person picked no longer exists.`);
        employeeId = null;
      }
      match = employeeId === null ? 'NONE' : byBiometric.get(acNo)?.id === employeeId ? 'LINKED' : 'CHOSEN';
    } else if (byBiometric.has(acNo)) {
      employeeId = byBiometric.get(acNo)?.id ?? null;
      match = 'LINKED';
    } else if (suggested.has(acNo)) {
      employeeId = suggested.get(acNo) ?? null;
      match = 'SUGGESTED';
    }
    const days = daysOf(group.rows);
    const person = employeeId === null ? undefined : byId.get(employeeId);
    preview.push({
      acNo,
      nameInFile: group.name,
      match,
      employeeId,
      employeeName: person ? fullName(person) : match === 'NEW' ? fullName(splitDeviceName(group.name)) : '',
      days: days.size,
      daysWithPunches: [...days.values()].filter(hasPunch).length,
    });
    if (match === 'NEW') {
      toCreate.set(acNo, { name: group.name, days });
    }
    if (employeeId !== null && (match === 'LINKED' || match === 'CHOSEN')) {
      const twice = [...toSave].find(([, v]) => v.employeeId === employeeId);
      if (twice) {
        problems.push(
          `AC-No. ${twice[0]} and ${acNo} are both linked to ${person ? fullName(person) : 'one person'}. Pick one.`,
        );
      }
      toSave.set(acNo, { employeeId, days });
    }
  }

  const dates = input.rows.map((r) => r.date).sort();
  const result: AttendanceUploadResult = {
    saved: false,
    dateFrom: dates[0] ?? '',
    dateTo: dates[dates.length - 1] ?? '',
    people: preview,
    daysToSave: [...toSave.values(), ...toCreate.values()].reduce((n, v) => n + v.days.size, 0),
    problems,
  };
  if (!input.apply) {
    return result;
  }
  if (problems.length > 0) {
    throw new AppError('VALIDATION', problems.join(' '));
  }
  if (toSave.size === 0 && toCreate.size === 0) {
    throw new AppError(
      'VALIDATION',
      'No AC-No. in this file is linked to a person, so there is nothing to save.',
    );
  }

  await prisma.$transaction(
    async (tx) => {
      // "Add as new person": create them first, then save their days like anyone else's.
      for (const [acNo, v] of toCreate) {
        const created = await createFromDevice(tx, acNo, v.name);
        toSave.set(acNo, { employeeId: created.id, days: v.days });
        const row = preview.find((p) => p.acNo === acNo);
        if (row) {
          row.employeeId = created.id;
          row.employeeName = fullName(created);
        }
      }
      // Biometric IDs HR picked in this upload. Whoever had that number before loses it.
      const newLinks = [...toSave].filter(([acNo, v]) => byBiometric.get(acNo)?.id !== v.employeeId);
      for (const [acNo, v] of newLinks) {
        await tx.employee.updateMany({
          where: { biometricId: acNo, NOT: { id: v.employeeId } },
          data: { biometricId: null },
        });
        await tx.employee.update({
          where: { id: v.employeeId },
          data: { biometricId: acNo, version: { increment: 1 } },
        });
      }

      const upload = await tx.biometricUpload.create({
        data: {
          fileName: input.fileName || 'biometric report',
          dateFrom: dayToDate(result.dateFrom),
          dateTo: dayToDate(result.dateTo),
          people: toSave.size,
          days: result.daysToSave,
          uploadedById: actor.employee.id,
        },
      });

      // Merge with what is saved already: the file's punches win, its blanks keep the old ones.
      const employeeIds = [...toSave.values()].map((v) => v.employeeId);
      const existing = await tx.attendanceDay.findMany({
        where: {
          employeeId: { in: employeeIds },
          date: { gte: dayToDate(result.dateFrom), lte: dayToDate(result.dateTo) },
        },
      });
      const old = new Map(existing.map((d) => [`${d.employeeId} ${dateToDay(d.date)}`, d]));
      // Days HR corrected keep HR's times.
      const rows = [...toSave.values()].flatMap((v) =>
        [...v.days]
          .filter(([date]) => !old.get(`${v.employeeId} ${date}`)?.correctedById)
          .map(([date, fresh]) => ({
            employeeId: v.employeeId,
            date: dayToDate(date),
            uploadId: upload.id,
            ...mergeDay(old.get(`${v.employeeId} ${date}`), fresh),
          })),
      );
      if (rows.length > 0) {
        await tx.attendanceDay.deleteMany({
          where: { OR: rows.map((r) => ({ employeeId: r.employeeId, date: r.date })) },
        });
        await tx.attendanceDay.createMany({ data: rows });
      }

      await audit(tx, actor, 'UPLOAD_BIOMETRIC', upload.id, {
        fileName: upload.fileName,
        dateFrom: result.dateFrom,
        dateTo: result.dateTo,
        people: toSave.size,
        days: rows.length,
        newBiometricIds: Object.fromEntries(newLinks.map(([acNo, v]) => [acNo, v.employeeId])),
        addedPeople: [...toCreate.keys()],
      });
    },
    { timeout: 60_000 },
  );
  return {
    ...result,
    saved: true,
    people: preview.map((p) => (p.match === 'CHOSEN' ? { ...p, match: 'LINKED' } : p)),
  };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * A person added from the biometric file, to be completed later under People: named as on the device, a
 * placeholder email (they can't sign in until HR enters the real one), the ORD division, regular, no roles.
 */
async function createFromDevice(tx: Tx, acNo: string, deviceName: string) {
  const name = splitDeviceName(deviceName);
  if (!name.firstName && !name.lastName) {
    name.firstName = `AC-No. ${acNo}`;
  }
  const slug = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[^A-Za-z]+/g, '')
      .toLowerCase();
  let email = `${[slug(name.firstName), slug(name.lastName)].filter(Boolean).join('.') || 'staff'}@placeholder.invalid`;
  if ((await tx.employee.findUnique({ where: { email } })) !== null) {
    email = email.replace('@', `.${acNo.replace(/[^0-9A-Za-z]/g, '')}@`);
  }
  const divisions = await tx.division.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });
  const division = divisions.find((d) => d.code === 'ORD') ?? divisions[0];
  if (division === undefined) {
    throw new AppError('VALIDATION', 'Add a division under Setup before adding people.');
  }
  return tx.employee.create({
    data: { email, ...name, divisionId: division.id, position: '', employmentType: 'REGULAR' },
  });
}

/** The latest uploads, newest first. */
export async function listUploads(): Promise<AttendanceUploadDto[]> {
  const uploads = await prisma.biometricUpload.findMany({
    orderBy: { uploadedAt: 'desc' },
    take: 50,
    include: { uploadedBy: true },
  });
  return uploads.map((u) => ({
    uploadId: u.id,
    fileName: u.fileName,
    dateFrom: dateToDay(u.dateFrom),
    dateTo: dateToDay(u.dateTo),
    people: u.people,
    days: u.days,
    uploadedBy: fullName(u.uploadedBy),
    uploadedAt: u.uploadedAt.toISOString(),
  }));
}
