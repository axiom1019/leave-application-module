/*
 * "Import staff and credits": HR uploads a spreadsheet of people (and optionally their balances).
 * The first call checks the rows (apply: false); the second saves them (apply: true).
 */
import { z } from 'zod';

const cell = z.string().max(300).optional();

/** One spreadsheet row; every cell is text, and a blank keeps what is on record. */
export const importStaffRow = z.object({
  lastName: cell,
  firstName: cell,
  middleName: cell,
  email: cell,
  division: cell,
  position: cell,
  salary: cell,
  employmentType: cell,
  vlBalance: cell,
  slBalance: cell,
  asOf: cell,
  schedule: cell,
  soloParent: cell,
  cocHours: cell,
  splLeft: cell,
  flLeft: cell,
  wellnessLeft: cell,
});
export type ImportStaffRow = z.infer<typeof importStaffRow>;

/** POST /api/import/staff */
export const importStaffInput = z.object({
  apply: z.boolean(),
  rows: z
    .array(importStaffRow)
    .min(1, 'The file has no rows')
    .max(500, 'Import at most 500 people at a time'),
});

export interface ImportRowResult {
  /** Spreadsheet row number (the header is row 1). */
  row: number;
  name: string;
  email: string;
  action: 'ADD' | 'UPDATE' | 'ERROR';
  problems: string[];
  details: string;
}
