/*
 * 201 files: each person's personal details, service record, eligibility and scanned papers. The items
 * follow the CSC Personal Data Sheet (CS Form 212, Revised 2025). Who may open one is isRecordsOfficer
 * in access.ts; everyone may open their own.
 */
import { z } from 'zod';
import type { EmploymentType } from './constants';
import { isoDate, text, version } from './schemaParts';

export const SEXES = ['MALE', 'FEMALE'] as const;
export const SEX_LABELS: Record<(typeof SEXES)[number], string> = { MALE: 'Male', FEMALE: 'Female' };

export const CIVIL_STATUSES = ['SINGLE', 'MARRIED', 'WIDOWED', 'SEPARATED', 'OTHER'] as const;
export const CIVIL_STATUS_LABELS: Record<(typeof CIVIL_STATUSES)[number], string> = {
  SINGLE: 'Single',
  MARRIED: 'Married',
  WIDOWED: 'Widowed',
  SEPARATED: 'Separated',
  OTHER: 'Other',
};

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export const APPOINTMENT_STATUSES = [
  'PERMANENT',
  'TEMPORARY',
  'COTERMINOUS',
  'CASUAL',
  'CONTRACTUAL',
  'COS',
  'JOB_ORDER',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  PERMANENT: 'Permanent',
  TEMPORARY: 'Temporary',
  COTERMINOUS: 'Coterminous',
  CASUAL: 'Casual',
  CONTRACTUAL: 'Contractual',
  COS: 'Contract of service',
  JOB_ORDER: 'Job order',
};

export const DOCUMENT_KINDS = [
  'PDS',
  'APPOINTMENT',
  'OATH',
  'ASSUMPTION',
  'POSITION_DESCRIPTION',
  'CONTRACT',
  'ELIGIBILITY',
  'EDUCATION',
  'TRAINING',
  'SALARY_NOTICE',
  'PERFORMANCE',
  'MEDICAL',
  'CLEARANCE',
  'BIRTH_CERTIFICATE',
  'MARRIAGE_CERTIFICATE',
  'COMMENDATION',
  'DISCIPLINARY',
  'OTHER',
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  PDS: 'Personal Data Sheet (CS Form 212)',
  APPOINTMENT: 'Appointment (CS Form 33)',
  OATH: 'Oath of office',
  ASSUMPTION: 'Certificate of assumption to duty',
  POSITION_DESCRIPTION: 'Position description form',
  CONTRACT: 'Contract of service or job order',
  ELIGIBILITY: 'Eligibility or licence',
  EDUCATION: 'Diploma or transcript of records',
  TRAINING: 'Training certificate',
  SALARY_NOTICE: 'Notice of salary adjustment or step increment',
  PERFORMANCE: 'Performance rating (IPCR)',
  MEDICAL: 'Medical certificate',
  CLEARANCE: 'Clearance (NBI, agency)',
  BIRTH_CERTIFICATE: 'Birth certificate',
  MARRIAGE_CERTIFICATE: 'Marriage certificate',
  COMMENDATION: 'Commendation or award',
  DISCIPLINARY: 'Disciplinary action',
  OTHER: 'Other document',
};

/** The papers every 201 file should have; the page lists the ones still missing. */
export const EXPECTED_DOCUMENTS: Record<EmploymentType, readonly DocumentKind[]> = {
  REGULAR: [
    'PDS',
    'APPOINTMENT',
    'OATH',
    'ASSUMPTION',
    'POSITION_DESCRIPTION',
    'ELIGIBILITY',
    'EDUCATION',
    'MEDICAL',
    'CLEARANCE',
    'BIRTH_CERTIFICATE',
  ],
  COS: ['PDS', 'CONTRACT', 'EDUCATION'],
};

export function missingDocuments(type: EmploymentType, have: Iterable<string>): DocumentKind[] {
  const kinds = new Set(have);
  return EXPECTED_DOCUMENTS[type].filter((kind) => !kinds.has(kind));
}

/** A date, or '' for not given. */
const optionalDate = z.union([z.literal(''), isoDate]);
const optionalChoice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.literal(''), z.enum(values)]);

/** PUT /api/records/:employeeId/personal. Everything may be blank, so it can be filled in bit by bit. */
export const savePersonalInput = z.object({
  /** 0 when nothing was saved yet. */
  version,
  birthDate: optionalDate,
  birthPlace: text(120),
  sex: optionalChoice(SEXES),
  civilStatus: optionalChoice(CIVIL_STATUSES),
  citizenship: text(60),
  bloodType: optionalChoice(BLOOD_TYPES),
  residentialAddress: text(300),
  permanentAddress: text(300),
  mobile: text(30),
  telephone: text(30),
  employeeNo: text(30),
  umid: text(30),
  pagibig: text(30),
  philhealth: text(30),
  philsys: text(30),
  tin: text(30),
  emergencyName: text(120),
  emergencyRelation: text(60),
  emergencyPhone: text(30),
});
export type PersonalDto = z.infer<typeof savePersonalInput>;

export const EMPTY_PERSONAL: PersonalDto = {
  version: 0,
  birthDate: '',
  birthPlace: '',
  sex: '',
  civilStatus: '',
  citizenship: '',
  bloodType: '',
  residentialAddress: '',
  permanentAddress: '',
  mobile: '',
  telephone: '',
  employeeNo: '',
  umid: '',
  pagibig: '',
  philhealth: '',
  philsys: '',
  tin: '',
  emergencyName: '',
  emergencyRelation: '',
  emergencyPhone: '',
};

export const saveServiceEntryInput = z
  .object({
    dateFrom: isoDate,
    /** '' = up to the present. */
    dateTo: optionalDate,
    position: text(120).min(1, 'Required'),
    status: z.enum(APPOINTMENT_STATUSES),
    salary: text(30),
    station: text(120),
    remarks: text(200),
  })
  .refine((v) => v.dateTo === '' || v.dateTo >= v.dateFrom, {
    path: ['dateTo'],
    message: 'The end date is before the start date',
  });
export type SaveServiceEntryInput = z.infer<typeof saveServiceEntryInput>;
export type ServiceEntryDto = SaveServiceEntryInput & { entryId: string };

export const saveEligibilityInput = z.object({
  title: text(160).min(1, 'Required'),
  rating: text(20),
  examDate: optionalDate,
  examPlace: text(120),
  licenseNumber: text(40),
  validUntil: optionalDate,
});
export type SaveEligibilityInput = z.infer<typeof saveEligibilityInput>;
export type EligibilityDto = SaveEligibilityInput & { eligibilityId: string };

/** Same limit as the Drive relay (gas-relay). */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const uploadDocumentInput = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  title: text(160),
  documentDate: optionalDate,
  /** A PDF, PNG or JPEG, base64 without the data: prefix. The API checks what it really is. */
  base64: z
    .string()
    .min(1, 'Choose a file')
    .max(Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4, 'The file is larger than 10 MB'),
});
export type UploadDocumentInput = z.infer<typeof uploadDocumentInput>;

export interface DocumentDto {
  documentId: string;
  kind: DocumentKind;
  title: string;
  documentDate: string;
  sizeBytes: number;
  uploadedAt: string;
}

/** One whole 201 file. */
export interface RecordDto {
  employeeId: string;
  employeeName: string;
  position: string;
  divisionName: string;
  employmentType: EmploymentType;
  personal: PersonalDto;
  service: ServiceEntryDto[];
  eligibilities: EligibilityDto[];
  documents: DocumentDto[];
  missing: DocumentKind[];
}

/** One row of the officer's list. Counts only, no personal details. */
export interface RecordSummaryDto {
  employeeId: string;
  employeeName: string;
  position: string;
  divisionName: string;
  divisionCode: string;
  employmentType: EmploymentType;
  /** false for people who left; their 201 file is kept. */
  isActive: boolean;
  hasPersonal: boolean;
  documentCount: number;
  missingCount: number;
}
