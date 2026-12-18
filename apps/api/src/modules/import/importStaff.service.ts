/*
 * Import staff and their leave credits from a spreadsheet, ported from the GAS app's importStaff.ts.
 * Always previewed first: the same checks run with apply = false and nothing is written. With
 * apply = true every valid row is written in one transaction; rows with problems are skipped and
 * reported. People are matched by email: an existing person is updated (their roles, signature and
 * anything the file leaves blank stay), a new one is added. HR and the administrator only.
 */
import { Prisma, type Employee } from '@prisma/client';
import { manilaDate, type ImportRowResult, type ImportStaffRow } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { dayToDate } from '../../lib/days';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';
import { checkRow, yes, type CheckedRow } from './importStaff.rules';

const keep = (value: string | undefined, old: string) =>
  value !== undefined && value.trim() !== '' ? value.trim() : old;

async function writeRow(
  tx: Db,
  actor: Actor,
  row: ImportStaffRow,
  c: CheckedRow,
  prev: Employee | undefined,
) {
  const data = {
    email: c.email,
    lastName: keep(row.lastName, prev?.lastName ?? ''),
    firstName: keep(row.firstName, prev?.firstName ?? ''),
    middleName: keep(row.middleName, prev?.middleName ?? ''),
    divisionId: c.division?.id ?? prev?.divisionId ?? '',
    position: keep(row.position, prev?.position ?? ''),
    salary: keep(row.salary, prev?.salary ?? ''),
    employmentType: c.type ? (c.cos ? 'COS' : 'REGULAR') : (prev?.employmentType ?? 'REGULAR'),
    soloParent: row.soloParent?.trim() ? yes(row.soloParent) && !c.cos : (prev?.soloParent ?? false),
    workSchedule: c.schedule
      ? c.schedule.startsWith('comp')
        ? 'COMPRESSED'
        : 'STANDARD'
      : (prev?.workSchedule ?? 'STANDARD'),
  } as const;
  let employeeId: string;
  if (prev) {
    await tx.$queryRaw`SELECT id FROM employees WHERE id = ${prev.id}::uuid FOR UPDATE`;
    await tx.employee.update({ where: { id: prev.id }, data: { ...data, version: { increment: 1 } } });
    employeeId = prev.id;
  } else {
    employeeId = (await tx.employee.create({ data })).id;
  }
  if (c.hasBalance) {
    const old = await tx.leaveCredit.findUnique({ where: { employeeId } });
    // A blank cell keeps the figure on record, but only for the same "as of" date it belongs to.
    const sameDate = old !== null && dayToDate(c.asOf).getTime() === old.asOf.getTime();
    const left = (value: number | undefined, kept: Prisma.Decimal | null | undefined) =>
      value !== undefined ? new Prisma.Decimal(value) : sameDate ? (kept ?? null) : null;
    const credit = {
      asOf: dayToDate(c.asOf),
      vlBalance: new Prisma.Decimal(c.vl ?? 0),
      slBalance: new Prisma.Decimal(c.sl ?? 0),
      splLeft: left(c.splLeft, old?.splLeft),
      flLeft: left(c.flLeft, old?.flLeft),
      wellnessLeft: left(c.wellnessLeft, old?.wellnessLeft),
      updatedById: actor.employee.id,
    };
    await tx.leaveCredit.upsert({ where: { employeeId }, create: { employeeId, ...credit }, update: credit });
  }
  if (c.coc) {
    await tx.cocEntry.create({
      data: {
        employeeId,
        earnedOn: dayToDate(c.asOf && c.asOf !== 'invalid' ? c.asOf : manilaDate(Date.now())),
        hours: new Prisma.Decimal(c.coc),
        reference: 'Opening COC balance (import)',
        createdById: actor.employee.id,
      },
    });
  }
  return tx.employee.findUniqueOrThrow({ where: { id: employeeId } });
}

async function run(tx: Db, actor: Actor, rows: ImportStaffRow[], apply: boolean): Promise<ImportRowResult[]> {
  const divisions = await tx.division.findMany();
  const byEmail = new Map((await tx.employee.findMany()).map((e) => [e.email, e]));
  const seen = new Set<string>();
  const out: ImportRowResult[] = [];
  for (const [index, row] of rows.entries()) {
    const prev = byEmail.get((row.email ?? '').trim().toLowerCase());
    const c = checkRow(row, index, prev, divisions, seen, manilaDate(Date.now()));
    if (c.problems.length > 0) {
      out.push({
        row: index + 2,
        name: c.name,
        email: c.email,
        action: 'ERROR',
        problems: c.problems,
        details: '',
      });
      continue;
    }
    const parts: string[] = [];
    if (c.hasBalance) parts.push(`VL ${c.vl ?? 0}, SL ${c.sl ?? 0} as of ${c.asOf}`);
    const leftParts = (
      [
        [c.splLeft, 'SPL left'],
        [c.flLeft, 'Forced leave left'],
        [c.wellnessLeft, 'Wellness left'],
      ] as const
    )
      .filter(([value]) => value !== undefined)
      .map(([value, label]) => `${label} ${value}`);
    if (leftParts.length > 0) parts.push(leftParts.join(', '));
    if (c.coc) parts.push(`${c.coc} hours of COC`);
    const action = prev ? 'UPDATE' : 'ADD';
    out.push({
      row: index + 2,
      name: c.name,
      email: c.email,
      action,
      problems: [],
      details: parts.join(' · '),
    });
    if (apply) {
      byEmail.set(c.email, await writeRow(tx, actor, row, c, prev));
    }
  }
  if (apply) {
    const done = out.filter((o) => o.action !== 'ERROR');
    await audit(tx, actor, 'IMPORT_STAFF', 'employees', {
      added: done.filter((o) => o.action === 'ADD').length,
      updated: done.filter((o) => o.action === 'UPDATE').length,
      skipped: out.length - done.length,
      people: done.map((o) => o.email),
    });
  }
  return out;
}

export async function importStaff(
  actor: Actor,
  rows: ImportStaffRow[],
  apply: boolean,
): Promise<ImportRowResult[]> {
  if (!apply) {
    return run(prisma, actor, rows, false);
  }
  return prisma.$transaction((tx) => run(tx, actor, rows, true), { timeout: 60_000 });
}
