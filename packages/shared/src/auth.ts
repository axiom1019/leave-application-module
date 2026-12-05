/*
 * Sign-in: what the browser sends to sign in (Google or an emailed 6-digit code), and what the API
 * answers with ("who am I"). The routes that use these come in Phase 3.
 */
import { z } from 'zod';
import type { EmployeeDto } from './employees';
import type { ScheduleChange } from './scheduleRules';
import { email } from './schemaParts';

/** Google sign-in: the ID token (a "credential") Google gives the browser. */
export const googleSignInInput = z.object({ credential: z.string().min(1).max(4096) });

export const requestCodeInput = z.object({ email });
export const verifyCodeInput = z.object({
  email,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

export interface Me {
  employee: EmployeeDto;
  /** Named OIC Regional Director for today. */
  isOicToday: boolean;
  /** The person's work schedule changes (their usual schedule is employee.workSchedule). */
  scheduleChanges: ScheduleChange[];
  /** Signs something: has a signatory role, chairs a division, or has been named OIC. */
  isSignatory: boolean;
  canFile: boolean;
  cannotFileReason: string;
  inboxCount: number;
}

/** GET /api/auth/me. `csrfToken` must be sent back in the X-CSRF-Token header on every write. */
export interface SessionDto {
  me: Me | null;
  csrfToken: string | null;
  environment: string;
  privacy: { text: string; approved: boolean; version: string };
}
