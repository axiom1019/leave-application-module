/*
 * Signing part 7 of the form: what a signatory sends when they sign (by hand or e-sign), what HR
 * sends when recording a hand signature, and the signature and step shapes the API sends back.
 */
import { z } from 'zod';
import { SIGN_METHODS, type Section, type SignMethod, type StepSignatory } from './constants';
import { isoDate, text, version } from './schemaParts';

/** 7.A certification of leave credits, as written by the Supervising AO. */
export const creditsCert = z.object({
  asOf: z.union([isoDate, z.literal('')]).optional(),
  vlEarned: text(20).optional(),
  vlLess: text(20).optional(),
  vlBalance: text(20).optional(),
  slEarned: text(20).optional(),
  slLess: text(20).optional(),
  slBalance: text(20).optional(),
});
export type CreditsCert = z.infer<typeof creditsCert>;

/** POST /api/applications/:id/sign */
export const signInput = z.object({
  method: z.enum(SIGN_METHODS),
  /** Version of the application the signer reviewed; refused if it changed since. */
  version,
  decision: z.enum(['CERTIFIED', 'FOR_APPROVAL', 'FOR_DISAPPROVAL', 'APPROVED', 'DISAPPROVED']),
  reason: text(300).optional(),
  credits: creditsCert.optional(),
  daysWithPay: text(20).optional(),
  daysWithoutPay: text(20).optional(),
  othersSpecify: text(120).optional(),
});
export type SignInput = z.infer<typeof signInput>;

/** POST /api/applications/:id/paper-signature: HR records a hand signature already on the paper form. */
export const recordPaperInput = signInput.omit({ method: true }).extend({
  /** Who signed the paper form. Defaults to the one person assigned to the step. */
  signerEmployeeId: z.string().max(64).optional(),
});
export type RecordPaperInput = z.infer<typeof recordPaperInput>;

export interface SignatureDto {
  signerName: string;
  signerTitle: string;
  method: SignMethod;
  decision: string;
  reason: string;
  credits: CreditsCert | null;
  daysWithPay: string;
  daysWithoutPay: string;
  othersSpecify: string;
  signedAt: string;
  recordedByName: string;
}

export interface StepDto {
  index: number;
  signatory: StepSignatory;
  section: Section;
  label: string;
  /** Who is expected to sign (name and title), or a note when nobody is assigned. */
  assignee: string;
  state: 'DONE' | 'CURRENT' | 'WAITING' | 'SKIPPED';
  signature: SignatureDto | null;
}
