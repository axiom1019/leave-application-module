/*
 * `npm run db:seed` runs this file. It loads the sample data from seedData.ts into your local database.
 * It is safe to run again: every row is matched by its code, email or date and updated, never doubled.
 * For local development only; the real staff list comes from HR or the GAS import (Phase 8).
 */
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { DEFAULT_SETTINGS, DIVISIONS, HOLIDAYS, TEST_PEOPLE } from './seedData';

config({ path: path.resolve(import.meta.dirname, '../.env'), quiet: true });

if (process.env.NODE_ENV === 'production') {
  console.error('The seed adds test accounts, so it refuses to run when NODE_ENV=production.');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

/** '2026-12-25' → a Date the database stores as that calendar day. */
function day(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

async function seedDivisions(): Promise<Map<string, string>> {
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

async function seedHolidays(): Promise<void> {
  for (const holiday of HOLIDAYS) {
    await prisma.holiday.upsert({
      where: { date: day(holiday.date) },
      update: { name: holiday.name },
      create: { date: day(holiday.date), name: holiday.name },
    });
  }
}

async function seedSettings(): Promise<void> {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    // Only add missing settings, so a setting you changed locally survives a re-seed.
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as Prisma.InputJsonValue },
    });
  }
}

async function seedPeople(divisionIdByCode: Map<string, string>): Promise<Map<string, string>> {
  const idByKey = new Map<string, string>();
  for (const person of TEST_PEOPLE) {
    const divisionId = divisionIdByCode.get(person.divisionCode);
    if (!divisionId) {
      throw new Error(`Test person ${person.key} names an unknown division ${person.divisionCode}`);
    }
    const fields = {
      firstName: person.firstName,
      lastName: person.lastName,
      divisionId,
      position: person.position,
      employmentType: person.employmentType,
      roles: person.roles,
      isActive: true,
    };
    const saved = await prisma.employee.upsert({
      where: { email: person.email },
      update: fields,
      create: { email: person.email, ...fields },
    });
    idByKey.set(person.key, saved.id);

    if (person.chiefOfDivision) {
      await prisma.division.update({ where: { id: divisionId }, data: { chiefEmployeeId: saved.id } });
    }
  }
  return idByKey;
}

/** Leave card balances for the regular test staff, and an OIC assignment for this month. */
async function seedCreditsAndOic(idByKey: Map<string, string>): Promise<void> {
  const hrId = idByKey.get('hr');
  const rdId = idByKey.get('rd');
  const oicId = idByKey.get('oic');
  if (!hrId || !rdId || !oicId) {
    throw new Error('The hr, rd and oic test people must exist before credits and OIC are seeded.');
  }

  for (const key of ['staff', 'chief', 'ao', 'cao', 'rd', 'oic', 'hr']) {
    const employeeId = idByKey.get(key);
    if (!employeeId) {
      continue;
    }
    await prisma.leaveCredit.upsert({
      where: { employeeId },
      update: {},
      create: {
        employeeId,
        asOf: day('2026-11-30'),
        vlBalance: new Prisma.Decimal(15),
        slBalance: new Prisma.Decimal(15),
        updatedById: hrId,
      },
    });
  }

  // The OIC test person may sign for the RD during the whole current month.
  const now = new Date();
  const firstOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lastOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const existing = await prisma.oicAssignment.findFirst({
    where: { employeeId: oicId, startDate: firstOfMonth, deletedAt: null },
  });
  if (!existing) {
    await prisma.oicAssignment.create({
      data: {
        employeeId: oicId,
        startDate: firstOfMonth,
        endDate: lastOfMonth,
        remarks: 'Sample OIC assignment from the seed',
        createdById: rdId,
      },
    });
  }
}

async function main(): Promise<void> {
  const divisionIdByCode = await seedDivisions();
  await seedHolidays();
  await seedSettings();
  const personIdByKey = await seedPeople(divisionIdByCode);
  await seedCreditsAndOic(personIdByKey);

  console.warn('Seed finished:');
  console.warn(`  divisions     ${await prisma.division.count()}`);
  console.warn(`  holidays      ${await prisma.holiday.count()}`);
  console.warn(`  settings      ${await prisma.setting.count()}`);
  console.warn(`  employees     ${await prisma.employee.count()}`);
  console.warn(`  leave credits ${await prisma.leaveCredit.count()}`);
  console.warn(`  OIC           ${await prisma.oicAssignment.count({ where: { deletedAt: null } })}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
