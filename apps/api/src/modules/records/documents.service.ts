/*
 * The scanned papers of a 201 file. The bytes go into storage (a server folder or the office Drive);
 * the table keeps the storage key. As in records.service.ts, the audit log never says what kind of
 * paper it was, because the viewer can read the log.
 */
import {
  DOCUMENT_KIND_LABELS,
  isRecordsOfficer,
  MAX_DOCUMENT_BYTES,
  type DocumentKind,
  type UploadDocumentInput,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dateToDay, dayToDate } from '../../lib/days';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { rolesOf } from '../../middleware/authorize';
import { audit } from '../audit/audit.service';
import { storage } from '../storage/storage.service';

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/** What the file really is, from its first bytes; the name and type the browser gives can be wrong. */
export function sniffType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return 'image/jpeg';
  }
  return null;
}

export async function uploadDocument(
  actor: Actor,
  employeeId: string,
  input: UploadDocumentInput,
): Promise<void> {
  const bytes = Buffer.from(input.base64, 'base64');
  const refuse = (message: string) => new AppError('VALIDATION', message, [{ path: 'base64', message }]);
  if (bytes.length > MAX_DOCUMENT_BYTES) {
    throw refuse('The file is larger than 10 MB.');
  }
  const mimeType = sniffType(bytes);
  if (mimeType === null) {
    throw refuse('Choose a PDF, PNG or JPEG file.');
  }
  const person = await prisma.employee.findFirst({ where: { id: employeeId } });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  // Saved before the database change, like signatures; an unused file is harmless. The name in storage
  // is only an id, so a folder listing says nothing about anyone.
  const fileKey = await storage().save(
    'document',
    `201-${employeeId}.${EXTENSIONS[mimeType]}`,
    bytes,
    mimeType,
  );
  await prisma.$transaction(async (tx) => {
    const created = await tx.personnelDocument.create({
      data: {
        employeeId,
        kind: input.kind,
        title: input.title,
        documentDate: input.documentDate === '' ? null : dayToDate(input.documentDate),
        fileKey,
        mimeType,
        sizeBytes: bytes.length,
        uploadedById: actor.employee.id,
      },
    });
    await audit(tx, actor, 'ADD_201_DOCUMENT', employeeId, { documentId: created.id });
  });
}

/** For the person it belongs to, or the 201 file officer. Anyone else is told it is not there. */
export async function documentFile(
  actor: Actor,
  documentId: string,
): Promise<{ bytes: Buffer; mimeType: string; fileName: string }> {
  const document = await prisma.personnelDocument.findFirst({
    where: { id: documentId, deletedAt: null },
    include: { employee: true },
  });
  const own = document?.employeeId === actor.employee.id;
  if (document === null || (!own && !isRecordsOfficer(rolesOf(actor.employee)))) {
    throw new AppError('NOT_FOUND', 'That document is not there.');
  }
  const bytes = await storage().read(document.fileKey);
  if (bytes === null) {
    throw new AppError('NOT_FOUND', 'The file could not be read from storage. Try again, or tell HR.');
  }
  if (!own) {
    await audit(prisma, actor, 'DOWNLOAD_201_DOCUMENT', document.employeeId, { documentId });
  }
  const name = [
    document.employee.lastName,
    document.title || DOCUMENT_KIND_LABELS[document.kind as DocumentKind],
    document.documentDate === null ? '' : dateToDay(document.documentDate),
  ];
  return {
    bytes,
    mimeType: document.mimeType,
    fileName: `${name
      .filter((part) => part !== '')
      .join(' - ')
      .replace(/[\\/:*?"<>|]/g, '-')}.${EXTENSIONS[document.mimeType]}`,
  };
}

export async function removeDocument(actor: Actor, documentId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const document = await tx.personnelDocument.findFirst({ where: { id: documentId, deletedAt: null } });
    if (document === null) {
      throw new AppError('NOT_FOUND', 'That document is not there.');
    }
    await tx.personnelDocument.update({ where: { id: documentId }, data: { deletedAt: new Date() } });
    await audit(tx, actor, 'REMOVE_201_DOCUMENT', document.employeeId, { documentId });
  });
}
