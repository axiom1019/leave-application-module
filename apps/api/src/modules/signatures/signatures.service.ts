/*
 * Specimen signatures ("My signature"), ported from the GAS app's admin.ts. Anyone may keep one: it
 * prints as the applicant's signature on their own forms, and signatories use it when they e-sign.
 * The image goes into storage (storage.service.ts); the employee row keeps only its key.
 */
import type { MySignatureDto } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { prisma } from '../../lib/prisma';
import { audit } from '../audit/audit.service';
import { storage } from '../storage/storage.service';

export async function uploadSignature(actor: Actor, pngBase64: string): Promise<{ ok: true }> {
  const me = actor.employee.id;
  // Saved before the database change, like the GAS app; an unused file is harmless.
  const key = await storage().save(
    'signature',
    `signature-${me}.png`,
    Buffer.from(pngBase64, 'base64'),
    'image/png',
  );
  await prisma.$transaction(async (tx) => {
    await tx.employee.update({
      where: { id: me },
      data: { signatureFileId: key, version: { increment: 1 } },
    });
    await audit(tx, actor, 'UPLOAD_SIGNATURE', me, {});
  });
  return { ok: true };
}

export async function mySignature(actor: Actor): Promise<MySignatureDto> {
  const person = await prisma.employee.findUnique({ where: { id: actor.employee.id } });
  if (!person?.signatureFileId) {
    return { pngBase64: null };
  }
  const bytes = await storage().read(person.signatureFileId);
  return { pngBase64: bytes === null ? null : bytes.toString('base64') };
}
