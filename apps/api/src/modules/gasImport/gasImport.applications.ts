/*
 * GAS import, part 2: applications with their signing steps, the signatures, the audit log, and the
 * yearly LA number counters (so the next application gets the next number). Upserted by id; audit rows
 * are only ever added (the database refuses to change them), so a second run adds none.
 */
import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { dayToDate } from '../../lib/days';
import { checked, done, driveKey, skip, type Run } from './gasImport.context';
import type { ExportFile } from './gasExport.schema';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A stable uuid made from text, for rows whose GAS key was not a uuid. */
function uuidFrom(text: string): string {
  const h = createHash('sha256').update(text).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function idempotencyKey(run: Run, applicationId: string, key: string): Promise<string> {
  const wanted = UUID.test(key) ? key.toLowerCase() : uuidFrom(`gas:${applicationId}`);
  const other = await run.tx.application.findUnique({
    where: { idempotencyKey: wanted },
    select: { id: true },
  });
  return other === null || other.id === applicationId ? wanted : uuidFrom(`gas:${applicationId}`);
}

export async function importApplications(run: Run, file: ExportFile): Promise<void> {
  for (const { raw, row } of checked(run, 'Applications', file.tables.Applications)) {
    const applicantId = run.employees.get(row.applicant_id);
    const divisionId = run.divisions.get(row.division_id);
    if (applicantId === undefined || divisionId === undefined) {
      skip(
        run,
        'Applications',
        raw,
        applicantId === undefined ? 'applicant_id: not in the file' : 'division_id: not in the file',
      );
      continue;
    }
    const id = row.application_id;
    const creditDays =
      row.credit_days.trim() === '' ? row.working_days : Number(row.credit_days) || row.working_days;
    const data = {
      applicantId,
      filedOn: dayToDate(row.filed_on),
      filedAt: row.filed_at,
      office: row.office,
      divisionId,
      lastName: row.last_name,
      firstName: row.first_name,
      middleName: row.middle_name,
      position: row.position,
      salary: row.salary,
      leaveType: row.leave_type as Prisma.ApplicationCreateInput['leaveType'],
      leaveTypeOther: row.leave_type_other,
      details: row.details_json as Prisma.InputJsonValue,
      dates: row.dates_json.map(dayToDate),
      workingDays: row.working_days,
      creditDays,
      commutationRequested: row.commutation === 'REQUESTED',
      currentStep: row.current_step,
      status: row.status,
      hrRemarks: row.hr_remarks,
      filedById: row.filed_by === null ? null : (run.employees.get(row.filed_by) ?? null),
      closedAt: row.closed_at,
      cancelReason: row.cancel_reason,
      pdfFileId: driveKey(row.pdf_file_id),
      idempotencyKey: await idempotencyKey(run, id, row.idempotency_key),
      version: row.version,
    };
    await run.tx.application.upsert({ where: { id }, create: { id, ...data }, update: data });
    await run.tx.applicationStep.deleteMany({ where: { applicationId: id } });
    await run.tx.applicationStep.createMany({
      data: row.flow_json.map((step, stepIndex) => ({
        applicationId: id,
        stepIndex,
        signatory: step.signatory,
        section: `S${step.section}` as const,
      })),
    });
    run.applications.add(id);
    done(run, 'Applications');
  }
}

const str = (value: unknown) => (typeof value === 'string' ? value.slice(0, 20) : '');

export async function importSignatures(run: Run, file: ExportFile): Promise<void> {
  for (const { raw, row } of checked(run, 'Signatures', file.tables.Signatures)) {
    const signerId = run.employees.get(row.signer_id);
    if (!run.applications.has(row.application_id) || signerId === undefined) {
      const reason = signerId === undefined ? 'signer_id: not in the file' : 'application_id: not imported';
      skip(run, 'Signatures', raw, reason);
      continue;
    }
    const data = row.data_json as { reason?: unknown; credits?: Record<string, unknown> } & Record<
      string,
      unknown
    >;
    const credits = data.credits ?? {};
    const asOf =
      typeof credits.asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(credits.asOf) ? credits.asOf : '';
    const values = {
      applicationId: row.application_id,
      stepIndex: row.step_index,
      section: `S${row.section}` as const,
      signatory: row.signatory,
      signerId,
      signerTitle: row.signer_title,
      method: row.method,
      decision: row.decision,
      reason: typeof data.reason === 'string' ? data.reason.slice(0, 300) : '',
      creditsAsOf: asOf === '' ? null : dayToDate(asOf),
      vlEarned: str(credits.vlEarned),
      vlLess: str(credits.vlLess),
      vlBalance: str(credits.vlBalance),
      slEarned: str(credits.slEarned),
      slLess: str(credits.slLess),
      slBalance: str(credits.slBalance),
      daysWithPay: str(data.daysWithPay),
      daysWithoutPay: str(data.daysWithoutPay),
      othersSpecify: typeof data.othersSpecify === 'string' ? data.othersSpecify.slice(0, 120) : '',
      signedAt: row.signed_at,
      recordedById: row.recorded_by === null ? null : (run.employees.get(row.recorded_by) ?? null),
      withdrawnAt: row.withdrawn_at,
    };
    const id = row.signature_id;
    await run.tx.signature.upsert({ where: { id }, create: { id, ...values }, update: values });
    done(run, 'Signatures');
  }
}

export async function importAuditLog(run: Run, file: ExportFile): Promise<void> {
  const list = checked(run, 'AuditLog', file.tables.AuditLog).map(({ row }) => ({
    id: row.log_id,
    at: row.at,
    actorId: row.actor_id === null ? null : (run.employees.get(row.actor_id) ?? null),
    actorEmail: row.actor_email,
    action: row.action,
    entityId: row.entity_id,
    detail: (row.detail_json ?? {}) as Prisma.InputJsonValue,
  }));
  for (let start = 0; start < list.length; start += 1000) {
    // Rows already there are left alone: the audit log is append-only.
    await run.tx.auditLog.createMany({ data: list.slice(start, start + 1000), skipDuplicates: true });
  }
  run.report.counts.AuditLog += list.length;
}

/** The next LA number of each year follows the highest one imported. */
export async function moveCounters(run: Run): Promise<void> {
  const highest = new Map<number, number>();
  for (const id of run.applications) {
    const [, year, number] = /^LA-(\d{4})-(\d+)$/.exec(id) ?? [];
    if (year !== undefined && number !== undefined) {
      highest.set(Number(year), Math.max(highest.get(Number(year)) ?? 0, Number(number)));
    }
  }
  for (const [year, top] of highest) {
    const row = await run.tx.applicationCounter.findUnique({ where: { year } });
    if (row === null) {
      await run.tx.applicationCounter.create({ data: { year, lastValue: top } });
    } else if (row.lastValue < top) {
      await run.tx.applicationCounter.update({ where: { year }, data: { lastValue: top } });
    }
  }
}
