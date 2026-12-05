/*
 * The file the GAS app's "Export data" button saves (format "dhsud-leave-gas-export", version 1): every
 * sheet tab, row by row, every cell as text. These schemas check each row and turn its text into typed
 * values; references to other rows (employee ids and so on) are resolved later by gasImport.service.ts.
 */
import { z } from 'zod';
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  LEAVE_TYPES,
  ROLES,
  SECTIONS,
  SIGNATORIES,
  SIGN_METHODS,
} from '@leave/shared';

export const TABLES = [
  'Divisions',
  'Employees',
  'Holidays',
  'Settings',
  'Applications',
  'Signatures',
  'OicAssignments',
  'LeaveCredits',
  'CocEntries',
  'ScheduleChanges',
  'Tardiness',
  'AuditLog',
] as const;
export type TableName = (typeof TABLES)[number];

const cellRow = z.record(z.string(), z.unknown());
export const exportFile = z.object({
  format: z.literal('dhsud-leave-gas-export', 'This is not a GAS leave app export file.'),
  version: z.literal(1, 'This export version is not supported.'),
  exportedAt: z.string(),
  exportedBy: z.string().default(''),
  environment: z.string().default(''),
  tables: z.object(
    Object.fromEntries(TABLES.map((t) => [t, z.array(cellRow).default([])])),
  ) as unknown as z.ZodType<Record<TableName, Record<string, unknown>[]>>,
});
export type ExportFile = z.infer<typeof exportFile>;

// ---- Cells: Sheets keeps everything as text ----
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (max: number) =>
  z.coerce
    .string()
    .default('')
    .transform((v) => v.trim().slice(0, max));
const uuid = z.coerce.string().trim().toLowerCase().regex(UUID, 'not a valid id');
/** An id, or null when blank or not an id (e.g. "setup" for rows the first setup wrote). */
const optUuid = z.coerce
  .string()
  .default('')
  .transform((v) => (UUID.test(v.trim()) ? v.trim().toLowerCase() : null));
const day = z.coerce
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'not a date (YYYY-MM-DD)');
const when = z.coerce
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'not a date and time')
  .transform((v) => new Date(v));
const optWhen = z.coerce
  .string()
  .default('')
  .transform((v) => (v.trim() === '' || Number.isNaN(Date.parse(v)) ? null : new Date(v)));
const bool = z.coerce
  .string()
  .default('')
  .transform((v) => v.trim().toUpperCase() === 'TRUE');
const number = z.coerce.string().trim().transform(Number).pipe(z.number().finite('not a number'));
const int = z.coerce.string().trim().transform(Number).pipe(z.number().int('not a whole number'));
const json = <T>(fallback: T) =>
  z.coerce
    .string()
    .default('')
    .transform((v): T => {
      try {
        return v ? (JSON.parse(v) as T) : fallback;
      } catch {
        return fallback;
      }
    });
const oneOf = <T extends readonly [string, ...string[]]>(values: T) =>
  z.coerce.string().trim().pipe(z.enum(values));
const STEP_SIGNATORIES = [...SIGNATORIES, 'CAO'] as const;
const leaveCodes = LEAVE_TYPES.map((t) => t.code) as unknown as readonly [string, ...string[]];

export const rows = {
  Divisions: z.object({
    division_id: uuid,
    code: text(20).pipe(z.string().min(1, 'missing code')),
    name: text(120).pipe(z.string().min(1, 'missing name')),
    chief_employee_id: optUuid,
    no_chief: bool,
    is_active: bool,
  }),
  Employees: z.object({
    employee_id: uuid,
    email: z.coerce.string().trim().toLowerCase().pipe(z.email('not a valid email')),
    last_name: text(80),
    first_name: text(80),
    middle_name: text(80),
    division_id: uuid,
    position: text(120),
    salary: text(30),
    employment_type: z.coerce
      .string()
      .default('')
      .transform((v) => (v.trim() === 'COS' ? 'COS' : 'REGULAR'))
      .pipe(z.enum(EMPLOYMENT_TYPES)),
    roles: z.coerce
      .string()
      .default('')
      .transform((v) => v.split(',').map((r) => r.trim()))
      .transform((list) =>
        list.filter((r): r is (typeof ROLES)[number] => (ROLES as readonly string[]).includes(r)),
      ),
    signature_file_id: text(200),
    is_active: bool,
    version: int.catch(1),
    solo_parent: bool,
    work_schedule: z.coerce
      .string()
      .default('')
      .transform((v) => (v.trim() === 'COMPRESSED' ? ('COMPRESSED' as const) : ('STANDARD' as const))),
  }),
  Holidays: z.object({ date: day, name: text(120).pipe(z.string().min(1, 'missing name')) }),
  Settings: z.object({
    key: text(60).pipe(z.string().min(1)),
    value: z.coerce.string(),
    updated_by: optUuid,
  }),
  Applications: z.object({
    application_id: z.coerce
      .string()
      .trim()
      .regex(/^LA-\d{4}-\d{4,}$/, 'not an LA number'),
    applicant_id: uuid,
    filed_on: day,
    filed_at: when,
    office: text(120),
    division_id: uuid,
    last_name: text(80),
    first_name: text(80),
    middle_name: text(80),
    position: text(120),
    salary: text(30),
    leave_type: oneOf(leaveCodes),
    leave_type_other: text(120),
    details_json: json<Record<string, unknown>>({}),
    dates_json: json<unknown[]>([]).pipe(z.array(day).min(1, 'no leave dates')),
    working_days: number,
    credit_days: z.coerce.string().default(''),
    commutation: z.coerce.string().default(''),
    flow_json: json<unknown[]>([]).pipe(
      z
        .array(z.object({ signatory: z.enum(STEP_SIGNATORIES), section: z.enum(SECTIONS) }))
        .min(1, 'no signing steps'),
    ),
    current_step: int,
    status: oneOf(APPLICATION_STATUSES),
    hr_remarks: text(300),
    filed_by: optUuid,
    closed_at: optWhen,
    cancel_reason: text(300),
    pdf_file_id: text(200),
    idempotency_key: z.coerce.string().default(''),
    version: int.catch(1),
  }),
  Signatures: z.object({
    signature_id: uuid,
    application_id: z.coerce.string().trim(),
    step_index: int,
    section: oneOf(SECTIONS),
    signatory: oneOf(STEP_SIGNATORIES),
    signer_id: uuid,
    signer_title: text(120),
    method: oneOf(SIGN_METHODS),
    decision: oneOf(['CERTIFIED', 'FOR_APPROVAL', 'FOR_DISAPPROVAL', 'APPROVED', 'DISAPPROVED'] as const),
    data_json: json<Record<string, unknown>>({}),
    signed_at: when,
    recorded_by: optUuid,
    withdrawn_at: optWhen,
  }),
  OicAssignments: z.object({
    assignment_id: uuid,
    employee_id: uuid,
    start_date: day,
    end_date: day,
    remarks: text(200),
    created_by: optUuid,
    created_at: optWhen,
    deleted_at: optWhen,
  }),
  LeaveCredits: z.object({
    employee_id: uuid,
    as_of: day,
    vl_balance: number,
    sl_balance: number,
    updated_by: optUuid,
  }),
  CocEntries: z.object({
    entry_id: uuid,
    employee_id: uuid,
    earned_on: day,
    hours: number,
    reference: text(200),
    created_by: optUuid,
    created_at: optWhen,
    deleted_at: optWhen,
  }),
  ScheduleChanges: z.object({
    entry_id: uuid,
    employee_id: uuid,
    effective_from: day,
    schedule: oneOf(['STANDARD', 'COMPRESSED'] as const),
    created_by: optUuid,
    created_at: optWhen,
    deleted_at: optWhen,
  }),
  Tardiness: z.object({
    entry_id: uuid,
    employee_id: uuid,
    month: z.coerce
      .string()
      .trim()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'not a month (YYYY-MM)'),
    minutes: int,
    remarks: text(200),
    created_by: optUuid,
    created_at: optWhen,
    deleted_at: optWhen,
  }),
  AuditLog: z.object({
    log_id: uuid,
    at: when,
    actor_id: optUuid,
    actor_email: text(254),
    action: text(60).pipe(z.string().min(1, 'missing action')),
    entity_id: text(64),
    detail_json: json<unknown>({}),
  }),
} satisfies Record<TableName, z.ZodType>;

export type Row<T extends TableName> = z.infer<(typeof rows)[T]>;
