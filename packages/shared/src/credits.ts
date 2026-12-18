/*
 * Leave credits: VL/SL balances HR enters, compensatory overtime credits (COC) for CTO, and monthly
 * tardiness/undertime that is deducted from VL (CSC MC No. 16, s. 2010). Forms and response shapes.
 */
import { z } from 'zod';
import type { EmploymentType } from './constants';
import { isoDate, month, text } from './schemaParts';

/** PUT /api/credits/:employeeId: balances copied from the HR leave card, as of a date. */
export const saveCreditsInput = z.object({
  asOf: isoDate,
  vlBalance: z.number().min(0).max(10_000),
  slBalance: z.number().min(0).max(10_000),
  // Days of the yearly allowance left on asOf; null or missing = not given (the full allowance).
  splLeft: z.number().min(0).max(3).nullable().optional(),
  flLeft: z.number().min(0).max(5).nullable().optional(),
  wellnessLeft: z.number().min(0).max(5).nullable().optional(),
});
export type SaveCreditsInput = z.infer<typeof saveCreditsInput>;

/**
 * POST /api/credits/:employeeId/coc. OVERTIME: the hours of overtime rendered that day; the app works
 * out the COC (cocRules.ts). EARNED: COC hours entered as they are (a beginning balance or a
 * correction). DEDUCTED: HR takes CTO hours off by hand.
 */
export const saveCocInput = z.object({
  earnedOn: isoDate,
  hours: z.number().positive('Enter the hours').max(400).multipleOf(0.5, 'Use whole or half hours'),
  reference: text(200).min(1, 'Enter the reference or reason'),
  kind: z.enum(['OVERTIME', 'EARNED', 'DEDUCTED']).optional(),
});
export type SaveCocInput = z.infer<typeof saveCocInput>;

/** POST /api/credits/:employeeId/tardiness */
export const saveTardinessInput = z.object({
  month,
  minutes: z
    .number()
    .int('Whole minutes')
    .positive('Enter the late and undertime')
    .max(60 * 200),
  remarks: text(200).optional(),
});
export type SaveTardinessInput = z.infer<typeof saveTardinessInput>;

export type CreditCode = 'VL' | 'SL' | 'FL' | 'SPL' | 'SOLO' | 'CTO' | 'WELLNESS';

/** One row of a leave credits table. Figures are working days. */
export interface CreditLine {
  code: CreditCode;
  label: string;
  /** Balance on record plus monthly earnings (VL, SL), the yearly allowance (FL, SPL, Wellness), or unexpired COC (CTO). */
  earned: number;
  /** Approved leave already taken from it. */
  used: number;
  /** Leave filed and not yet decided or filed by HR. */
  onHold: number;
  available: number;
  note: string;
}

export interface CreditsDto {
  employeeId: string;
  employeeName: string;
  divisionName: string;
  /** Short name (e.g. AFD), for tables on small screens. */
  divisionCode: string;
  employmentType: EmploymentType;
  /** Date of the VL/SL balance HR entered from the leave card; '' if none yet. */
  asOf: string;
  vlBalance: number;
  slBalance: number;
  /** Days of the yearly SPL, forced leave and wellness allowance left on asOf (HR's summary); null = not given. */
  splLeft: number | null;
  flLeft: number | null;
  wellnessLeft: number | null;
  lines: CreditLine[];
}

/**
 * One transaction in a leave credit's history: what was earned or deducted on a date, and what was left
 * after it. Figures are working days (CTO too: 8 COC hours make a day). Leave filed and not yet decided
 * is on hold: it already counts against the balance, as it does in the credits table.
 */
export interface CreditTransaction {
  date: string;
  description: string;
  /** The leave application number, or HR's reference for a COC entry; '' if none. */
  reference: string;
  earned: number;
  deducted: number;
  /** What is left after this transaction. */
  balance: number;
  onHold: boolean;
}

/** GET /api/credits/(me|:employeeId)/history: one entry per line of the credits table, same order. */
export interface CreditHistoryDto {
  code: CreditCode;
  label: string;
  /** Why the history starts where it does (e.g. "From the leave card balance as of ..."). */
  note: string;
  transactions: CreditTransaction[];
}

export interface CocDto {
  entryId: string;
  employeeId: string;
  earnedOn: string;
  hours: number;
  reference: string;
  expiresOn: string;
  remainingHours: number;
  /** EARNED: COC from overtime. DEDUCTED: hours HR took off by hand. */
  kind: 'EARNED' | 'DEDUCTED';
  /** Hours of overtime rendered, when the COC was worked out from overtime; null otherwise. */
  overtimeHours: number | null;
  /** 1 (working day) or 1.5 (weekend, holiday, day off), with overtimeHours. */
  rate: number | null;
  /** Why fewer hours counted than were worked out (the 40 or 120-hour cap); '' if none. */
  note: string;
}

/** One row on the back of a Certificate of COC Earned: a CTO (or HR deduction) taken from it. */
export interface CocCertificateUse {
  date: string;
  /** The leave application number, or HR's reference for a deduction. */
  reference: string;
  usedHours: number;
  remainingHours: number;
}

/** A Certificate of COC Earned (Annex A of CSC-DBM JC No. 2, s. 2004) for one person and month. */
export interface CocCertificateDto {
  employeeId: string;
  employeeName: string;
  /** 'YYYY-MM' */
  month: string;
  /** COC earned in the month. */
  hours: number;
  /** The last day of the month; the certificate is issued then. */
  dateIssued: string;
  /** False while the month is not over yet. */
  issued: boolean;
  validUntil: string;
  uses: CocCertificateUse[];
  remainingHours: number;
}

/** A month's late and undertime HR recorded, and the VL it takes. */
export interface TardinessDto {
  entryId: string;
  employeeId: string;
  month: string;
  minutes: number;
  remarks: string;
  days: number;
}
