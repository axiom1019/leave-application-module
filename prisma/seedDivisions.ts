/*
 * Adds the Region 10 divisions, or updates them if they are already there, matched by code. Running it
 * again never adds a second copy. Used by seed.ts and by the API's database tests.
 */
import type { PrismaClient } from '@prisma/client';
import { DIVISIONS } from './seedData';

/** Returns each division's id by its code, e.g. 'AFD' → '3f1c…'. */
export async function upsertDivisions(prisma: PrismaClient): Promise<Map<string, string>> {
  const idByCode = new Map<string, string>();
  for (const division of DIVISIONS) {
    const saved = await prisma.division.upsert({
      where: { code: division.code },
      update: { name: division.name, noChief: division.noChief },
      create: division,
    });
    idByCode.set(division.code, saved.id);
  }
  return idByCode;
}
