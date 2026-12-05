/*
 * GAS import, part 1: divisions, staff, holidays and settings, then each person's OIC dates, leave card
 * balance, COC, work schedule changes and late/undertime. Every row is upserted by its id, so running
 * the same file again changes nothing.
 */
import type { Prisma } from '@prisma/client';
import { DEFAULT_SETTINGS } from '@leave/shared';
import { dayToDate } from '../../lib/days';
import { checked, done, driveKey, skip, type Run } from './gasImport.context';
import type { ExportFile } from './gasExport.schema';

/** Imports the divisions; returns each one's chief (a GAS employee id), set once the people are in. */
export async function importDivisions(run: Run, file: ExportFile): Promise<[string, string | null][]> {
  const chiefs: [string, string | null][] = [];
  for (const { row } of checked(run, 'Divisions', file.tables.Divisions)) {
    const sameCode = await run.tx.division.findUnique({ where: { code: row.code } });
    const id = sameCode?.id ?? row.division_id;
    const data = { code: row.code, name: row.name, noChief: row.no_chief, isActive: row.is_active };
    if (sameCode !== null && sameCode.id !== row.division_id) {
      await run.tx.division.update({ where: { id }, data });
    } else {
      await run.tx.division.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
    run.divisions.set(row.division_id, id);
    chiefs.push([id, row.chief_employee_id]);
    done(run, 'Divisions');
  }
  return chiefs;
}

export async function importEmployees(
  run: Run,
  file: ExportFile,
  chiefs: [string, string | null][],
): Promise<void> {
  for (const { raw, row } of checked(run, 'Employees', file.tables.Employees)) {
    const divisionId = run.divisions.get(row.division_id);
    if (divisionId === undefined) {
      skip(run, 'Employees', raw, 'division_id: not in the file');
      continue;
    }
    const sameEmail = await run.tx.employee.findUnique({ where: { email: row.email } });
    const id = sameEmail?.id ?? row.employee_id;
    const data = {
      email: row.email,
      lastName: row.last_name,
      firstName: row.first_name,
      middleName: row.middle_name,
      divisionId,
      position: row.position,
      salary: row.salary,
      employmentType: row.employment_type,
      soloParent: row.solo_parent,
      workSchedule: row.work_schedule,
      roles: row.roles,
      signatureFileId: driveKey(row.signature_file_id),
      isActive: row.is_active,
      version: row.version,
    };
    await run.tx.employee.upsert({ where: { id }, create: { id, ...data }, update: data });
    run.employees.set(row.employee_id, id);
    done(run, 'Employees');
  }
  // Division chiefs, now that the people are in.
  for (const [id, gasChief] of chiefs) {
    const chief = gasChief === null ? null : (run.employees.get(gasChief) ?? null);
    await run.tx.division.update({ where: { id }, data: { chiefEmployeeId: chief } });
  }
}

export async function importHolidaysAndSettings(run: Run, file: ExportFile): Promise<void> {
  for (const { row } of checked(run, 'Holidays', file.tables.Holidays)) {
    const date = dayToDate(row.date);
    await run.tx.holiday.upsert({
      where: { date },
      create: { date, name: row.name },
      update: { name: row.name },
    });
    done(run, 'Holidays');
  }
  for (const { raw, row } of checked(run, 'Settings', file.tables.Settings)) {
    if (!(row.key in DEFAULT_SETTINGS)) {
      skip(run, 'Settings', raw, 'not a setting the new app uses');
      continue;
    }
    let value: Prisma.InputJsonValue;
    try {
      value = JSON.parse(row.value) as Prisma.InputJsonValue;
    } catch {
      skip(run, 'Settings', raw, 'value: not valid JSON');
      continue;
    }
    const updatedById = row.updated_by === null ? null : (run.employees.get(row.updated_by) ?? null);
    await run.tx.setting.upsert({
      where: { key: row.key },
      create: { key: row.key, value, updatedById },
      update: { value, updatedById },
    });
    done(run, 'Settings');
  }
}

/** The person a row belongs to, and who made it (the person themself when the maker is unknown). */
function people(run: Run, employeeId: string, createdBy: string | null) {
  const owner = run.employees.get(employeeId);
  const maker = createdBy === null ? undefined : run.employees.get(createdBy);
  return owner === undefined ? null : { owner, maker: maker ?? owner };
}

export async function importPersonRecords(run: Run, file: ExportFile): Promise<void> {
  for (const { raw, row } of checked(run, 'OicAssignments', file.tables.OicAssignments)) {
    const who = people(run, row.employee_id, row.created_by);
    if (who === null) {
      skip(run, 'OicAssignments', raw, 'employee_id: not in the file');
      continue;
    }
    const data = {
      employeeId: who.owner,
      startDate: dayToDate(row.start_date),
      endDate: dayToDate(row.end_date),
      remarks: row.remarks,
      createdById: who.maker,
      createdAt: row.created_at ?? new Date(),
      deletedAt: row.deleted_at,
    };
    const id = row.assignment_id;
    await run.tx.oicAssignment.upsert({ where: { id }, create: { id, ...data }, update: data });
    done(run, 'OicAssignments');
  }
  for (const { raw, row } of checked(run, 'LeaveCredits', file.tables.LeaveCredits)) {
    const who = people(run, row.employee_id, row.updated_by);
    if (who === null) {
      skip(run, 'LeaveCredits', raw, 'employee_id: not in the file');
      continue;
    }
    const data = {
      asOf: dayToDate(row.as_of),
      vlBalance: row.vl_balance,
      slBalance: row.sl_balance,
      updatedById: who.maker,
    };
    await run.tx.leaveCredit.upsert({
      where: { employeeId: who.owner },
      create: { employeeId: who.owner, ...data },
      update: data,
    });
    done(run, 'LeaveCredits');
  }
  for (const { raw, row } of checked(run, 'CocEntries', file.tables.CocEntries)) {
    const who = people(run, row.employee_id, row.created_by);
    if (who === null) {
      skip(run, 'CocEntries', raw, 'employee_id: not in the file');
      continue;
    }
    const data = {
      employeeId: who.owner,
      earnedOn: dayToDate(row.earned_on),
      hours: row.hours,
      reference: row.reference,
      createdById: who.maker,
      createdAt: row.created_at ?? new Date(),
      deletedAt: row.deleted_at,
    };
    await run.tx.cocEntry.upsert({
      where: { id: row.entry_id },
      create: { id: row.entry_id, ...data },
      update: data,
    });
    done(run, 'CocEntries');
  }
  for (const { raw, row } of checked(run, 'ScheduleChanges', file.tables.ScheduleChanges)) {
    const who = people(run, row.employee_id, row.created_by);
    if (who === null) {
      skip(run, 'ScheduleChanges', raw, 'employee_id: not in the file');
      continue;
    }
    const data = {
      employeeId: who.owner,
      effectiveFrom: dayToDate(row.effective_from),
      schedule: row.schedule,
      createdById: who.maker,
      createdAt: row.created_at ?? new Date(),
      deletedAt: row.deleted_at,
    };
    const id = row.entry_id;
    await run.tx.scheduleChange.upsert({ where: { id }, create: { id, ...data }, update: data });
    done(run, 'ScheduleChanges');
  }
  for (const { raw, row } of checked(run, 'Tardiness', file.tables.Tardiness)) {
    const who = people(run, row.employee_id, row.created_by);
    if (who === null) {
      skip(run, 'Tardiness', raw, 'employee_id: not in the file');
      continue;
    }
    const data = {
      employeeId: who.owner,
      month: dayToDate(`${row.month}-01`),
      minutes: row.minutes,
      remarks: row.remarks,
      createdById: who.maker,
      createdAt: row.created_at ?? new Date(),
      deletedAt: row.deleted_at,
    };
    await run.tx.tardiness.upsert({
      where: { id: row.entry_id },
      create: { id: row.entry_id, ...data },
      update: data,
    });
    done(run, 'Tardiness');
  }
}
