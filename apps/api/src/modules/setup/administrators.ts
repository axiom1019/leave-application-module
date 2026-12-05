/*
 * The administrators listed in ADMIN_EMAILS (.env), registered when the API starts, as the GAS app's
 * setup step did with its extra administrator addresses: each address that is not registered yet is added
 * once, as an active person with the ADMIN and HR roles in the Office of the Regional Director, so they can
 * sign in on a brand-new database and register everyone else. Someone already registered is left alone.
 * Any Region 10 division that is missing is added first (HR picks the chiefs later).
 */
import type { PrismaClient } from '@prisma/client';
import { DIVISIONS } from '../../../../../prisma/seedData';
import { writeAuditEntry } from '../audit/audit.service';

export interface AdminEntry {
  email: string;
  lastName: string;
  firstName: string;
  middleName: string;
}

/**
 * "Arvin Ian S. Pelonia" → last "Pelonia", first "Arvin Ian", middle "S.". With no name the person is
 * "System Administrator", as in GAS; they can correct it under My profile.
 */
export function splitName(fullName: string): Omit<AdminEntry, 'email'> {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) {
    return { lastName: 'Administrator', firstName: 'System', middleName: '' };
  }
  const lastName = words.pop() ?? '';
  const initial = words.length > 1 && /^[A-Za-z]\.?$/.test(words[words.length - 1] ?? '') ? words.pop() : '';
  return { lastName, firstName: words.join(' '), middleName: initial ?? '' };
}

/**
 * ADMIN_EMAILS: addresses separated by commas, each either "name@example.com" or
 * "Full Name <name@example.com>". Lower-cased, trimmed, and each address once.
 */
export function parseAdminEmails(text: string): AdminEntry[] {
  const seen = new Set<string>();
  const entries: AdminEntry[] = [];
  for (const part of text.split(',')) {
    const match = /^(.*)<([^>]+)>\s*$/.exec(part.trim());
    const email = (match ? (match[2] ?? '') : part).trim().toLowerCase();
    if (email === '' || seen.has(email)) {
      continue;
    }
    seen.add(email);
    entries.push({ email, ...splitName(match ? (match[1] ?? '') : '') });
  }
  return entries;
}

/** Registers the listed administrators that are missing. Returns the addresses it added. */
export async function registerAdministrators(prisma: PrismaClient, admins: AdminEntry[]): Promise<string[]> {
  if (admins.length === 0) {
    return [];
  }
  return prisma.$transaction(async (db) => {
    const codes = new Set((await db.division.findMany({ select: { code: true } })).map((d) => d.code));
    for (const division of DIVISIONS) {
      if (!codes.has(division.code)) {
        await db.division.create({ data: division });
      }
    }
    const ord = await db.division.findUniqueOrThrow({ where: { code: 'ORD' } });
    const added: string[] = [];
    for (const admin of admins) {
      if (await db.employee.findUnique({ where: { email: admin.email } })) {
        continue;
      }
      const person = await db.employee.create({
        data: { ...admin, divisionId: ord.id, position: 'System Administrator', roles: ['ADMIN', 'HR'] },
      });
      await writeAuditEntry(db, `setup-${Date.now()}`, {
        actorId: person.id,
        actorEmail: person.email,
        action: 'SETUP',
        entityId: person.id,
        detail: { registered: 'administrator from ADMIN_EMAILS' },
      });
      added.push(admin.email);
    }
    return added;
  });
}
