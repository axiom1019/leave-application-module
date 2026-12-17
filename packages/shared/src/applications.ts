/*
 * Leave applications: the CSC Form No. 6 the applicant fills in (6.A–6.D), the HR actions on a whole
 * application (cancel, file, Central Office decision), list filters, and the application shapes the
 * API sends back. Signing a section lives in signing.ts.
 */
import { z } from 'zod';
import type { ApplicationStatus } from './constants';
import { LEAVE_TYPE_CODES, type LeaveTypeCode } from './leaveTypes';
import { isoDate, text } from './schemaParts';
import type { CreditsCert, StepDto } from './signing';

/** 6.B details. Which ones are required depends on the leave type (see leaveForm below). */
export const leaveDetails = z.object({
  location: z.enum(['PH', 'ABROAD']).optional(),
  locationText: text(200).optional(),
  sick: z.enum(['HOSPITAL', 'OUTPATIENT']).optional(),
  illness: text(200).optional(),
  study: z.enum(['MASTERS', 'BAR']).optional(),
  otherPurpose: z.enum(['MONETIZATION', 'TERMINAL']).optional(),
  /** Wellness leave: "Purpose of Leave" on FORM-ASHRDD-031. */
  purpose: text(300).optional(),
  /** CTO: hours of COC to use (8 make a day). */
  hours: z
    .number()
    .positive()
    .max(10 * 366)
    .multipleOf(0.5)
    .optional(),
  /** Dates among the inclusive dates taken as half days (counted as 0.5). */
  halfDays: z.array(isoDate).max(366).optional(),
});
export type LeaveDetails = z.infer<typeof leaveDetails>;

/** Items 6.A to 6.D. Items 1 to 5 come from the employee record, not from the form. */
export const leaveForm = z
  .object({
    leaveType: z.enum(LEAVE_TYPE_CODES),
    leaveTypeOther: text(120).optional(),
    details: leaveDetails,
    dates: z.array(isoDate).min(1, 'Pick at least one date').max(366),
    commutation: z.enum(['REQUESTED', 'NOT_REQUESTED']),
  })
  .superRefine((form, ctx) => {
    const type = form.leaveType;
    const details = form.details;

    if (type === 'OTHERS' && !form.leaveTypeOther && !details.otherPurpose) {
      ctx.addIssue({
        code: 'custom',
        path: ['leaveTypeOther'],
        message: 'Specify the leave, or choose monetization or terminal leave',
      });
    }
    if (type === 'SL' && !details.sick) {
      ctx.addIssue({
        code: 'custom',
        path: ['details', 'sick'],
        message: 'Choose in hospital or out patient',
      });
    }
    if (type === 'VL' || type === 'SPL') {
      if (!details.location) {
        ctx.addIssue({
          code: 'custom',
          path: ['details', 'location'],
          message: 'Choose within the Philippines or abroad',
        });
      }
      if (details.location === 'ABROAD' && !details.locationText) {
        ctx.addIssue({ code: 'custom', path: ['details', 'locationText'], message: 'Specify the country' });
      }
    }
    if (type === 'CTO' && !details.hours) {
      ctx.addIssue({ code: 'custom', path: ['details', 'hours'], message: 'Enter the hours of CTO to use' });
    }
    if (type === 'WELLNESS' && !details.purpose) {
      ctx.addIssue({
        code: 'custom',
        path: ['details', 'purpose'],
        message: 'State the purpose of the leave',
      });
    }
    if (type === 'STUDY' && !details.study) {
      ctx.addIssue({
        code: 'custom',
        path: ['details', 'study'],
        message: 'Choose the purpose of the study leave',
      });
    }
  });
export type LeaveForm = z.infer<typeof leaveForm>;

/** POST /api/applications. The idempotency key stops a double click from filing twice. */
export const fileLeaveInput = z.object({ idempotencyKey: z.string().uuid(), form: leaveForm });
export type FileLeaveInput = z.infer<typeof fileLeaveInput>;

export const cancelInput = z.object({ reason: text(300).optional() });
export const fileApplicationInput = z.object({ remarks: text(300).optional() });
export const centralOfficeInput = z.object({
  decision: z.enum(['APPROVED', 'DISAPPROVED']),
  remarks: text(300).optional(),
});

/** GET /api/applications query string (HR's list). */
export const listApplicationsInput = z.object({
  status: z.string().max(20).optional(),
  query: text(80).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

export interface ApplicationSummary {
  applicationId: string;
  filedOn: string;
  applicantId: string;
  applicantName: string;
  divisionName: string;
  /** Short name (e.g. AFD), for tables on small screens. */
  divisionCode: string;
  leaveType: LeaveTypeCode;
  leaveTypeLabel: string;
  inclusiveDates: string;
  firstDate: string;
  workingDays: number;
  status: ApplicationStatus;
  statusLabel: string;
  /** Who it is waiting for, e.g. "Division Chief (Juan Dela Cruz)". Empty when not pending. */
  waitingFor: string;
}

/** One credit an application uses, as the signatories see it. */
export interface CreditsLeftRow {
  label: string;
  unit: 'days' | 'hours';
  /** Left before this application (other pending applications already taken off). */
  before: number;
  thisApplication: number;
  after: number;
  /** Set when there is no balance on record, so the numbers mean nothing. */
  note: string;
}

export interface ApplicationDetail extends ApplicationSummary {
  version: number;
  office: string;
  lastName: string;
  firstName: string;
  middleName: string;
  position: string;
  salary: string;
  leaveTypeOther: string;
  details: LeaveDetails;
  dates: string[];
  commutation: 'REQUESTED' | 'NOT_REQUESTED';
  steps: StepDto[];
  hrRemarks: string;
  cancelReason: string;
  /** Prefill for 7.A when leave credits are tracked in the app. */
  creditsPrefill: CreditsCert | null;
  /** What the applicant has left of the credits this leave uses, so signatories can see it. */
  creditsLeft: CreditsLeftRow[];
  /** What the person looking at it may do now (the server checks again on every action). */
  can: {
    cancel: boolean;
    /** The caller can sign the current step themselves. */
    sign: boolean;
    esign: boolean;
    /** HR can record a hand signature already on paper for the current step. */
    recordPaper: boolean;
    withdraw: boolean;
    file: boolean;
    /** HR can record Central Office's decision on forwarded leave. */
    centralOffice: boolean;
  };
}
