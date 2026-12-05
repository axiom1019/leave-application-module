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
});
export type SaveCreditsInput = z.infer<typeof saveCreditsInput>;

/** POST /api/credits/:employeeId/coc (kind DEDUCTED: HR takes CTO hours off by hand) */
export const saveCocInput = z.object({
  earnedOn: isoDate,
  hours: z.number().positive('Enter the hours').max(400).multipleOf(0.5, 'Use whole or half hours'),
  reference: text(200).min(1, 'Enter the reference or reason'),
  kind: z.enum(['EARNED', 'DEDUCTED']).optional(),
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
  employmentType: EmploymentType;
  /** Date of the VL/SL balance HR entered from the leave card; '' if none yet. */
  asOf: string;
  vlBalance: number;
  slBalance: number;
  lines: CreditLine[];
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
