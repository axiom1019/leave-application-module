/*
 * Divisions of the regional office and who chairs each one (the Division Chief signs for its staff).
 */
import { z } from 'zod';
import { text } from './schemaParts';

export const saveDivisionInput = z.object({
  name: text(120).min(1, 'Required'),
  code: text(20).min(1, 'Required'),
  chiefEmployeeId: z.string().max(64).optional(),
  /** The division has no chief (its staff go straight to the next signatory). */
  noChief: z.boolean().optional(),
  isActive: z.boolean(),
});
export type SaveDivisionInput = z.infer<typeof saveDivisionInput>;

export interface DivisionDto {
  divisionId: string;
  code: string;
  name: string;
  chiefEmployeeId: string;
  chiefName: string;
  noChief: boolean;
  isActive: boolean;
}
