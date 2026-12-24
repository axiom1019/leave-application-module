/*
 * Fixed values the whole app agrees on: roles, statuses, form sections, work schedules and sign-in limits.
 * The API and the web app both import from here, so a label or a limit is written down only once.
 * Ported from the GAS app's shared/constants.ts.
 */

/** The app's name everywhere people see it (renamed from "Online Application for Leave", 2026-12-16). Leave is one part of it. */
export const APP_NAME = 'HRIS';
export const APP_FULL_NAME = 'Human Resource Information System';
export const TIMEZONE = 'Asia/Manila';
/** Who people contact when they can't sign in (owner request, 2026-12-03). */
export const SYSTEM_ADMIN = 'Arvin Ian S. Pelonia';
/** The Philippines has no daylight saving time, so Manila is always UTC+8. */
export const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Roles HR assigns. Every registered employee can also file their own leave. */
/**
 * Roles the system administrator ticks on People. The office jobs are split (Ace, 2026-12-18): one leave
 * officer per group of staff, a DTR officer, a schedule officer and a view-only role.
 */
export const ROLES = [
  'DIVISION_CHIEF',
  'SUPERVISING_AO',
  'CAO',
  'REGIONAL_DIRECTOR',
  'LEAVE_REGULAR',
  'LEAVE_COS',
  'DTR',
  'SCHEDULES',
  'RECORDS',
  'VIEWER',
  'ADMIN',
] as const;
export type Role = (typeof ROLES)[number];
/** What the OIC Regional Director signs as (Ace, 2026-12-17). The form adds their own position and "(Officer-In-Charge)". */
export const OIC_RD_TITLE = 'For the Regional Director';

/** OIC signatures saved before 2026-12-17 say "OIC, Regional Director"; show them the way they are signed now. */
export function shownSignerTitle(title: string): string {
  return title === 'OIC, Regional Director' ? OIC_RD_TITLE : title;
}

export const ROLE_LABELS: Record<Role, string> = {
  DIVISION_CHIEF: 'Division Chief',
  SUPERVISING_AO: 'Supervising Administrative Officer',
  CAO: 'Chief Administrative Officer (CAO)',
  REGIONAL_DIRECTOR: 'Regional Director',
  LEAVE_REGULAR: 'Leave officer (Regular staff)',
  LEAVE_COS: 'Leave officer (COS/JO staff)',
  DTR: 'DTR officer',
  SCHEDULES: 'Schedule officer',
  RECORDS: '201 file officer',
  VIEWER: 'Viewer (view only)',
  ADMIN: 'System administrator',
};

export const ROLE_HINTS: Partial<Record<Role, string>> = {
  LEAVE_REGULAR:
    'Handles leave, credits, COC and late/undertime of regular staff, and gets their new-application emails.',
  LEAVE_COS: 'Handles leave, credits and COC of COS/JO staff, and gets their new-application emails.',
  DTR: "Uploads biometrics, fixes punches, prints anyone's DTR and sends late and undertime to leave.",
  SCHEDULES: 'Sets skeletal or compressed per person, office hours memos and holidays.',
  RECORDS: "Keeps everyone's 201 file: personal details, service record, eligibility and scanned papers.",
  VIEWER: 'Sees every office page but cannot change anything. No salaries, emails or 201 files.',
};

/** The three signatories on every application. Which section each signs is a setting (see SignatoryFlow). */
export const SIGNATORIES = ['DIVISION_CHIEF', 'SUPERVISING_AO', 'REGIONAL_DIRECTOR'] as const;
export type Signatory = (typeof SIGNATORIES)[number];
/**
 * Who signs a step of an application: the three above, plus the Chief Administrative Officer, who
 * also recommends (7.B) after the Supervising AO certifies credits, when Settings say so.
 */
export type StepSignatory = Signatory | 'CAO';

/** CSC Form No. 6 section 7 parts. 7C covers both 7.C (approved for) and 7.D (disapproved due to). */
export const SECTIONS = ['7A', '7B', '7C'] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_LABELS: Record<Section, string> = {
  '7A': '7.A Certification of leave credits',
  '7B': '7.B Recommendation',
  '7C': '7.C/7.D Approval or disapproval',
};

/**
 * Work schedules (DHSUD Region 10). Compressed: Monday to Thursday, 7:00 AM to 6:00 PM (10 hours),
 * so a leave day takes 1.25 days of credit (10 / 8) and a half day 0.625. Standard (skeletal or
 * regular): 8-hour days, Monday to Friday (skeletal: 7 AM to 4 PM Monday to Thursday, 8 AM to 5 PM
 * Friday), so a day takes 1 day of credit.
 */
export const WORK_SCHEDULES = ['STANDARD', 'COMPRESSED'] as const;
/** A person's own schedule (People, Work schedules). */
export type PersonSchedule = (typeof WORK_SCHEDULES)[number];
/**
 * MEMO_8_TO_5: office-wide 8:00 AM to 5:00 PM, Monday to Friday, for the dates of a Central Office memo
 * (e.g. the rest of a holiday week). Not a person's own schedule: HR sets it under Work schedules →
 * Office hours memos, and it applies to everyone on those dates (Ace, 2026-12-17).
 */
export type WorkSchedule = PersonSchedule | 'MEMO_8_TO_5';

interface WorkScheduleInfo {
  label: string;
  hours: number;
  /** Days of the week worked: 0 = Sunday … 6 = Saturday. */
  weekdays: readonly number[];
}

export const WORK_SCHEDULE_INFO: Record<WorkSchedule, WorkScheduleInfo> = {
  STANDARD: {
    label: 'Skeletal / regular: 8 hours a day, Monday to Friday',
    hours: 8,
    weekdays: [1, 2, 3, 4, 5],
  },
  COMPRESSED: {
    label: 'Compressed: 7:00 AM to 6:00 PM, Monday to Thursday (10 hours)',
    hours: 10,
    weekdays: [1, 2, 3, 4],
  },
  MEMO_8_TO_5: {
    label: 'Office memo: 8:00 AM to 5:00 PM, Monday to Friday',
    hours: 8,
    weekdays: [1, 2, 3, 4, 5],
  },
};

/** Days of leave credit one working day of leave takes (leave credits are counted in 8-hour days). */
export function creditPerDay(schedule: WorkSchedule): number {
  return WORK_SCHEDULE_INFO[schedule].hours / 8;
}

export const EMPLOYMENT_TYPES = ['REGULAR', 'COS'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

/**
 * FORWARDED: the Regional Director's own leave, sent to DHSUD Central Office for approval. That
 * approval happens outside this app; HR records whether it came back approved or disapproved.
 */
export const APPLICATION_STATUSES = [
  'PENDING',
  'FOR_FILING',
  'FORWARDED',
  'APPROVED',
  'DISAPPROVED',
  'CANCELLED',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  PENDING: 'For signature',
  FOR_FILING: 'Signed, for HR filing',
  FORWARDED: 'Forwarded to Central Office',
  APPROVED: 'Approved',
  DISAPPROVED: 'Disapproved',
  CANCELLED: 'Cancelled',
};

export const SIGN_METHODS = ['PAPER', 'ESIGN'] as const;
export type SignMethod = (typeof SIGN_METHODS)[number];

export const LEAVE_CREDITS_MODES = ['LEAVE_CARD', 'TRACKED'] as const;
export type LeaveCreditsMode = (typeof LEAVE_CREDITS_MODES)[number];

/** Default domain treated as govmail (DHSUD Google Workspace). */
export const GOVMAIL_DOMAIN = 'dhsud.gov.ph';

/**
 * Default session length. The GAS app's 6 hours came from CacheService's limit; the server reads
 * SESSION_HOURS from .env and falls back to this.
 */
export const DEFAULT_SESSION_HOURS = 6;
/** Email sign-in codes: valid 10 minutes, 5 wrong tries, at most 5 codes an hour per address. */
export const CODE_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;
export const CODE_MAX_SENDS_PER_HOUR = 5;
