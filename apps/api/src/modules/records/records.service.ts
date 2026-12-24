/*
 * 201 files: personal details, service record and eligibility (documents.service.ts has the scans).
 * The routes let only the 201 file officer and the administrator near someone else's file.
 *
 * The viewer can read the audit log but not 201 files, so audit entries here never hold a value from
 * one: only whose file it was and which items changed.
 */
import {
  EMPTY_PERSONAL,
  fullName,
  missingDocuments,
  manilaDate,
  type AppointmentStatus,
  type DocumentKind,
  type PersonalDto,
  type RecordDto,
  type RecordSummaryDto,
  type SaveEligibilityInput,
  type SaveServiceEntryInput,
} from '@leave/shared';
import type { PersonalRecord } from '@prisma/client';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';
import { readSettings } from '../settings/settings.service';

const day = (date: Date | null) => (date === null ? '' : dateToDay(date));
const dateOrNull = (value: string) => (value === '' ? null : dayToDate(value));

/** Locks the person's row, so two saves on one 201 file run one after the other. */
export async function lockPerson(tx: Db, employeeId: string): Promise<void> {
  const rows = await tx.$queryRaw<unknown[]>`
    SELECT id FROM employees WHERE id::text = ${employeeId} FOR UPDATE`;
  if (rows.length === 0) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
}

export async function listRecords(): Promise<RecordSummaryDto[]> {
  const people = await prisma.employee.findMany({
    include: {
      division: true,
      personalRecord: { select: { employeeId: true } },
      documents: { where: { deletedAt: null }, select: { kind: true } },
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  });
  return people.map((person) => ({
    employeeId: person.id,
    employeeName: fullName(person),
    position: person.position,
    divisionName: person.division.name,
    divisionCode: person.division.code,
    employmentType: person.employmentType,
    isActive: person.isActive,
    hasPersonal: person.personalRecord !== null,
    documentCount: person.documents.length,
    missingCount: missingDocuments(
      person.employmentType,
      person.documents.map((d) => d.kind),
    ).length,
  }));
}

function toPersonal(row: PersonalRecord | null): PersonalDto {
  if (row === null) {
    return EMPTY_PERSONAL;
  }
  const { employeeId: _employeeId, updatedById: _by, updatedAt: _at, birthDate, ...rest } = row;
  return { ...rest, birthDate: day(birthDate) } as PersonalDto;
}

export async function getRecord(actor: Actor, employeeId: string): Promise<RecordDto> {
  const person = await prisma.employee.findFirst({
    where: { id: employeeId },
    include: {
      division: true,
      personalRecord: true,
      serviceEntries: { where: { deletedAt: null }, orderBy: { dateFrom: 'desc' } },
      eligibilities: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
      documents: { where: { deletedAt: null }, orderBy: { uploadedAt: 'desc' } },
    },
  });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  // Opening someone else's file is written down too, not only changing it.
  if (employeeId !== actor.employee.id) {
    await audit(prisma, actor, 'VIEW_201_FILE', employeeId);
  }
  return {
    employeeId: person.id,
    employeeName: fullName(person),
    position: person.position,
    divisionName: person.division.name,
    employmentType: person.employmentType,
    personal: toPersonal(person.personalRecord),
    service: person.serviceEntries.map((e) => ({
      entryId: e.id,
      dateFrom: dateToDay(e.dateFrom),
      dateTo: day(e.dateTo),
      position: e.position,
      status: e.status as AppointmentStatus,
      salary: e.salary,
      station: e.station,
      remarks: e.remarks,
    })),
    eligibilities: person.eligibilities.map((e) => ({
      eligibilityId: e.id,
      title: e.title,
      rating: e.rating,
      examDate: day(e.examDate),
      examPlace: e.examPlace,
      licenseNumber: e.licenseNumber,
      validUntil: day(e.validUntil),
    })),
    documents: person.documents.map((d) => ({
      documentId: d.id,
      kind: d.kind as DocumentKind,
      title: d.title,
      documentDate: day(d.documentDate),
      sizeBytes: d.sizeBytes,
      uploadedAt: d.uploadedAt.toISOString(),
    })),
    missing: missingDocuments(
      person.employmentType,
      person.documents.map((d) => d.kind),
    ),
  };
}

/** Your own details, when Settings let staff edit their own profile. */
export async function saveOwnPersonal(actor: Actor, input: PersonalDto): Promise<void> {
  if (!(await readSettings()).profileSelfEdit) {
    throw new AppError('FORBIDDEN', 'Editing your own details is switched off. Ask HR to correct them.');
  }
  await savePersonal(actor, actor.employee.id, input);
}

export async function savePersonal(actor: Actor, employeeId: string, input: PersonalDto): Promise<void> {
  if (input.birthDate !== '' && input.birthDate >= manilaDate(Date.now())) {
    throw new AppError('VALIDATION', 'Check the date of birth.', [
      { path: 'birthDate', message: 'The date of birth must be in the past' },
    ]);
  }
  await prisma.$transaction(async (tx) => {
    await lockPerson(tx, employeeId);
    const row = await tx.personalRecord.findUnique({ where: { employeeId } });
    const before = toPersonal(row);
    if (before.version !== input.version) {
      throw new AppError('STALE_VERSION', 'Someone else changed this record. Reload and try again.');
    }
    const changed = (Object.keys(EMPTY_PERSONAL) as (keyof PersonalDto)[]).filter(
      (key) => key !== 'version' && before[key] !== input[key],
    );
    const data = {
      ...input,
      birthDate: dateOrNull(input.birthDate),
      version: input.version + 1,
      updatedById: actor.employee.id,
    };
    await tx.personalRecord.upsert({
      where: { employeeId },
      create: { ...data, employeeId },
      update: data,
    });
    await audit(tx, actor, 'SAVE_201_PERSONAL', employeeId, { changed });
  });
}

/** Adds a line (no entryId) or corrects one. Only one line may run up to the present. */
export async function saveServiceEntry(
  actor: Actor,
  employeeId: string,
  entryId: string | undefined,
  input: SaveServiceEntryInput,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockPerson(tx, employeeId);
    const others = await tx.serviceEntry.findMany({ where: { employeeId, deletedAt: null } });
    if (entryId !== undefined && !others.some((e) => e.id === entryId)) {
      throw new AppError('NOT_FOUND', 'That service record line is not there.');
    }
    const open = others.find((e) => e.id !== entryId && e.dateTo === null);
    if (input.dateTo === '' && open !== undefined) {
      throw new AppError(
        'VALIDATION',
        `"${open.position}" from ${dateToDay(open.dateFrom)} has no end date yet. Enter its end date first.`,
        [{ path: 'dateTo', message: 'Another line already runs up to the present' }],
      );
    }
    const data = { ...input, dateFrom: dayToDate(input.dateFrom), dateTo: dateOrNull(input.dateTo) };
    // The same start date and position twice is a double click, not a second appointment.
    if (
      others.some(
        (e) => e.id !== entryId && dateToDay(e.dateFrom) === input.dateFrom && e.position === input.position,
      )
    ) {
      throw new AppError('CONFLICT', 'That position with that start date is already on the service record.');
    }
    const saved =
      entryId === undefined
        ? await tx.serviceEntry.create({ data: { ...data, employeeId, createdById: actor.employee.id } })
        : await tx.serviceEntry.update({ where: { id: entryId }, data });
    await audit(tx, actor, entryId === undefined ? 'ADD_201_SERVICE' : 'CHANGE_201_SERVICE', employeeId, {
      entryId: saved.id,
    });
  });
}

export async function removeServiceEntry(actor: Actor, employeeId: string, entryId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.serviceEntry.updateMany({
      where: { id: entryId, employeeId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) {
      throw new AppError('NOT_FOUND', 'That service record line is not there.');
    }
    await audit(tx, actor, 'REMOVE_201_SERVICE', employeeId, { entryId });
  });
}

export async function saveEligibility(
  actor: Actor,
  employeeId: string,
  eligibilityId: string | undefined,
  input: SaveEligibilityInput,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockPerson(tx, employeeId);
    const others = await tx.eligibility.findMany({ where: { employeeId, deletedAt: null } });
    if (eligibilityId !== undefined && !others.some((e) => e.id === eligibilityId)) {
      throw new AppError('NOT_FOUND', 'That eligibility is not there.');
    }
    if (
      others.some(
        (e) =>
          e.id !== eligibilityId &&
          e.title.toLowerCase() === input.title.toLowerCase() &&
          day(e.examDate) === input.examDate,
      )
    ) {
      throw new AppError('CONFLICT', 'That eligibility is already in this 201 file.');
    }
    const data = {
      ...input,
      examDate: dateOrNull(input.examDate),
      validUntil: dateOrNull(input.validUntil),
    };
    const saved =
      eligibilityId === undefined
        ? await tx.eligibility.create({ data: { ...data, employeeId, createdById: actor.employee.id } })
        : await tx.eligibility.update({ where: { id: eligibilityId }, data });
    await audit(
      tx,
      actor,
      eligibilityId === undefined ? 'ADD_201_ELIGIBILITY' : 'CHANGE_201_ELIGIBILITY',
      employeeId,
      { eligibilityId: saved.id },
    );
  });
}

export async function removeEligibility(
  actor: Actor,
  employeeId: string,
  eligibilityId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.eligibility.updateMany({
      where: { id: eligibilityId, employeeId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) {
      throw new AppError('NOT_FOUND', 'That eligibility is not there.');
    }
    await audit(tx, actor, 'REMOVE_201_ELIGIBILITY', employeeId, { eligibilityId });
  });
}
