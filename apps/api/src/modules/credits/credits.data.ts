/*
 * Reads what the credit rules (credits.rules.ts) need from the database: the leave card balance,
 * applications, COC entries, late/undertime and schedule changes. One person, or everyone at once
 * for HR's list (a fixed number of queries either way).
 */
import type { Employee } from '@prisma/client';
import { fullName, manilaDate, type CreditsDto, type LeaveDetails } from '@leave/shared';
import { dateToDay } from '../../lib/days';
import { AppError } from '../../lib/errors';
import type { Db } from '../audit/audit.service';
import {
  buildCredits,
  type CocRow,
  type CreditApp,
  type CreditInputs,
  type TardinessRow,
} from './credits.rules';

function groupBy<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return groups;
}

/** The credit inputs of each person given, by employee id. */
export async function loadCreditInputs(db: Db, people: Employee[]): Promise<Map<string, CreditInputs>> {
  const ids = people.map((person) => person.id);
  const [divisions, credits, apps, coc, tardiness, changes] = await Promise.all([
    db.division.findMany(),
    db.leaveCredit.findMany({ where: { employeeId: { in: ids } } }),
    db.application.findMany({
      where: { applicantId: { in: ids } },
      select: {
        id: true,
        applicantId: true,
        leaveType: true,
        status: true,
        filedOn: true,
        dates: true,
        workingDays: true,
        creditDays: true,
        details: true,
      },
    }),
    db.cocEntry.findMany({ where: { employeeId: { in: ids }, deletedAt: null } }),
    db.tardiness.findMany({ where: { employeeId: { in: ids }, deletedAt: null } }),
    db.scheduleChange.findMany({
      where: { employeeId: { in: ids }, deletedAt: null, schedule: 'COMPRESSED' },
    }),
  ]);
  const divisionNames = new Map(divisions.map((division) => [division.id, division.name]));
  const divisionCodes = new Map(divisions.map((division) => [division.id, division.code]));
  const creditOf = new Map(credits.map((row) => [row.employeeId, row]));
  const appsOf = groupBy(apps, (row) => row.applicantId);
  const cocOf = groupBy(coc, (row) => row.employeeId);
  const lateOf = groupBy(tardiness, (row) => row.employeeId);
  const compressedIds = new Set(changes.map((row) => row.employeeId));

  const result = new Map<string, CreditInputs>();
  for (const person of people) {
    const card = creditOf.get(person.id);
    result.set(person.id, {
      employeeId: person.id,
      employeeName: fullName(person),
      divisionName: divisionNames.get(person.divisionId) ?? '',
      divisionCode: divisionCodes.get(person.divisionId) ?? '',
      employmentType: person.employmentType,
      soloParent: person.soloParent,
      compressedAny: person.workSchedule === 'COMPRESSED' || compressedIds.has(person.id),
      asOf: card === undefined ? '' : dateToDay(card.asOf),
      vlBalance: card === undefined ? 0 : Number(card.vlBalance),
      slBalance: card === undefined ? 0 : Number(card.slBalance),
      splLeft: card === undefined || card === null || card.splLeft === null ? null : Number(card.splLeft),
      flLeft: card === undefined || card === null || card.flLeft === null ? null : Number(card.flLeft),
      wellnessLeft:
        card === undefined || card === null || card.wellnessLeft === null ? null : Number(card.wellnessLeft),
      apps: (appsOf.get(person.id) ?? []).map((row): CreditApp => ({
        id: row.id,
        leaveType: row.leaveType,
        status: row.status,
        filedOn: dateToDay(row.filedOn),
        dates: row.dates.map(dateToDay).sort(),
        workingDays: Number(row.workingDays),
        creditDays: Number(row.creditDays),
        hours: (row.details as LeaveDetails).hours,
      })),
      coc: (cocOf.get(person.id) ?? []).map((row): CocRow => ({
        entryId: row.id,
        earnedOn: dateToDay(row.earnedOn),
        hours: Number(row.hours),
        reference: row.reference,
        overtimeHours: row.overtimeHours === null ? null : Number(row.overtimeHours),
      })),
      tardiness: (lateOf.get(person.id) ?? []).map((row): TardinessRow => ({
        entryId: row.id,
        month: dateToDay(row.month).slice(0, 7),
        minutes: row.minutes,
        remarks: row.remarks,
      })),
    });
  }
  return result;
}

export async function personOf(db: Db, employeeId: string): Promise<Employee> {
  const person = await db.employee.findUnique({ where: { id: employeeId } });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  return person;
}

/** One person's credits as of `asOf` (today, unless a yearly allowance for another year is wanted). */
export async function creditsFor(
  db: Db,
  person: Employee,
  asOf = manilaDate(Date.now()),
  exceptApplicationId = '',
): Promise<CreditsDto> {
  const inputs = (await loadCreditInputs(db, [person])).get(person.id) as CreditInputs;
  if (exceptApplicationId !== '') {
    inputs.apps = inputs.apps.filter((app) => app.id !== exceptApplicationId);
  }
  return buildCredits(inputs, asOf);
}

/** Holds the person's row until the transaction ends, so two changes to one balance take turns. */
export async function lockPerson(tx: Db, employeeId: string): Promise<Employee> {
  await tx.$queryRaw`SELECT id FROM employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
  return personOf(tx, employeeId);
}
