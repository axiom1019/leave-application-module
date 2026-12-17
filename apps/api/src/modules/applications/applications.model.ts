/*
 * The shapes the leave rules work with, and how they are read from the database. An application's
 * signing steps and its active signatures are loaded with it. The Ctx is everything needed to work
 * out who may act on an application (people, divisions, settings, OICs, holidays, today), read once per request.
 */
import type { Division, Employee, Prisma, Signature } from '@prisma/client';
import {
  manilaDate,
  type ApplicationStatus,
  type LeaveDetails,
  type LeaveTypeCode,
  type Section,
  type SettingsDto,
  type StepSignatory,
} from '@leave/shared';
import { dateToDay } from '../../lib/days';
import { AppError } from '../../lib/errors';
import type { Db } from '../audit/audit.service';
import { readSettings } from '../settings/settings.service';
import { holidaysInForce } from '../holidays/holidays.service';

export interface FlowStep {
  signatory: StepSignatory;
  section: Section;
}

export interface Oic {
  employeeId: string;
  startDate: string;
  endDate: string;
}

/** One application as the rules see it: plain values, dates as 'YYYY-MM-DD'. */
export interface App {
  id: string;
  applicantId: string;
  filedOn: string;
  office: string;
  divisionId: string;
  lastName: string;
  firstName: string;
  middleName: string;
  position: string;
  salary: string;
  leaveType: LeaveTypeCode;
  leaveTypeOther: string;
  details: LeaveDetails;
  dates: string[];
  workingDays: number;
  creditDays: number;
  commutationRequested: boolean;
  flow: FlowStep[];
  currentStep: number;
  status: ApplicationStatus;
  hrRemarks: string;
  cancelReason: string;
  version: number;
}

/** Active (not withdrawn) signatures, by step index. */
export type Signatures = Map<number, Signature>;

export interface Ctx {
  db: Db;
  employees: Map<string, Employee>;
  divisions: Map<string, Division>;
  settings: SettingsDto;
  oics: Oic[];
  holidays: Set<string>;
  today: string;
}

export async function loadCtx(db: Db): Promise<Ctx> {
  const [employees, divisions, settings, oics, holidays] = await Promise.all([
    db.employee.findMany(),
    db.division.findMany(),
    readSettings(db),
    db.oicAssignment.findMany({ where: { deletedAt: null } }),
    holidaysInForce(db),
  ]);
  return {
    db,
    employees: new Map(employees.map((person) => [person.id, person])),
    divisions: new Map(divisions.map((division) => [division.id, division])),
    settings,
    oics: oics.map((row) => ({
      employeeId: row.employeeId,
      startDate: dateToDay(row.startDate),
      endDate: dateToDay(row.endDate),
    })),
    holidays: new Set(holidays.keys()),
    today: manilaDate(Date.now()),
  };
}

type AppRow = Prisma.ApplicationGetPayload<{ include: { steps: true } }>;

export function toApp(row: AppRow): App {
  const steps = [...row.steps].sort((a, b) => a.stepIndex - b.stepIndex);
  return {
    id: row.id,
    applicantId: row.applicantId,
    filedOn: dateToDay(row.filedOn),
    office: row.office,
    divisionId: row.divisionId,
    lastName: row.lastName,
    firstName: row.firstName,
    middleName: row.middleName,
    position: row.position,
    salary: row.salary,
    leaveType: row.leaveType,
    leaveTypeOther: row.leaveTypeOther,
    details: row.details as LeaveDetails,
    dates: row.dates.map(dateToDay),
    workingDays: Number(row.workingDays),
    creditDays: Number(row.creditDays),
    commutationRequested: row.commutationRequested,
    flow: steps.map((step) => ({
      signatory: step.signatory,
      section: step.section.slice(1) as Section,
    })),
    currentStep: row.currentStep,
    status: row.status,
    hrRemarks: row.hrRemarks,
    cancelReason: row.cancelReason,
    version: row.version,
  };
}

export async function loadApp(db: Db, applicationId: string): Promise<App> {
  const row = await db.application.findUnique({ where: { id: applicationId }, include: { steps: true } });
  if (row === null) {
    throw new AppError('NOT_FOUND', 'Application not found.');
  }
  return toApp(row);
}

export async function activeSignatures(db: Db, applicationId: string): Promise<Signatures> {
  const rows = await db.signature.findMany({ where: { applicationId, withdrawnAt: null } });
  return new Map(rows.map((row) => [row.stepIndex, row]));
}

/** '7A' (shared) ↔ 'S7A' (the database enum; names can't start with a digit). */
export function sectionToDb(section: Section): 'S7A' | 'S7B' | 'S7C' {
  return `S${section}`;
}
