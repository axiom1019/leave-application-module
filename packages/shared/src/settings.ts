/*
 * Settings the administrator changes under Setup → Settings: signatory order and section mapping,
 * leave credits mode, pilot divisions, e-signature switch, form header, and the HR notice email.
 * Also the "bootstrap" data every page needs when the app opens.
 */
import { z } from 'zod';
import {
  LEAVE_CREDITS_MODES,
  SECTIONS,
  SIGNATORIES,
  type LeaveCreditsMode,
  type Section,
  type Signatory,
} from './constants';
import type { HolidayDto } from './holidays';
import { email, id, text } from './schemaParts';

/** Which signatory signs which section of part 7, in signing order. Each one and each section once. */
export const signatoryFlow = z
  .array(z.object({ signatory: z.enum(SIGNATORIES), section: z.enum(SECTIONS) }))
  .length(3)
  .refine((flow) => new Set(flow.map((step) => step.signatory)).size === 3, 'Each signatory appears once')
  .refine((flow) => new Set(flow.map((step) => step.section)).size === 3, 'Each section is signed once');
export type SignatoryFlow = z.infer<typeof signatoryFlow>;

export const settingsInput = z.object({
  agencyName: text(150).min(1),
  agencyAddress: text(200),
  signatoryFlow,
  leaveCreditsMode: z.enum(LEAVE_CREDITS_MODES),
  pilotDivisionIds: z.array(id).max(50),
  esignEnabled: z.boolean(),
  hrNotifyEmail: z.union([email, z.literal('')]),
  profileSelfEdit: z.boolean(),
  caoRecommends: z.boolean(),
});
export type SettingsInput = z.infer<typeof settingsInput>;

export interface SettingsDto {
  agencyName: string;
  agencyAddress: string;
  signatoryFlow: { signatory: Signatory; section: Section }[];
  leaveCreditsMode: LeaveCreditsMode;
  /** Empty means every division may file. */
  pilotDivisionIds: string[];
  esignEnabled: boolean;
  /** '' means everyone with the HR role gets the "ready for filing" email. */
  hrNotifyEmail: string;
  /** Staff may correct their own name, position and salary under My profile. */
  profileSelfEdit: boolean;
  /** The Chief Administrative Officer also recommends (7.B), after the Supervising AO. */
  caoRecommends: boolean;
}

/** What the app loads once when it opens. */
export interface BootstrapDto {
  settings: SettingsDto;
  holidays: HolidayDto[];
  /** Today's Manila date. */
  today: string;
}

/** Settings used until the administrator changes them (the GAS app's DEFAULT_SETTINGS). */
export const DEFAULT_SETTINGS: SettingsDto = {
  agencyName: 'Department of Human Settlements and Urban Development - Region 10',
  agencyAddress: '2nd Floor, Limketkai Gateway Tower 2, Limketkai Center, Lapasan, Cagayan de Oro City',
  signatoryFlow: [
    { signatory: 'DIVISION_CHIEF', section: '7B' },
    { signatory: 'SUPERVISING_AO', section: '7A' },
    { signatory: 'REGIONAL_DIRECTOR', section: '7C' },
  ],
  leaveCreditsMode: 'LEAVE_CARD',
  pilotDivisionIds: [],
  esignEnabled: false,
  profileSelfEdit: true,
  caoRecommends: true,
  hrNotifyEmail: '',
};
