/*
 * Checks for one row of the "Import staff and credits" spreadsheet, ported from the GAS app's
 * importStaff.ts. Pure functions: they read the row and what is on record, and say what is wrong.
 */
import type { Division, Employee } from '@prisma/client';
import { asOfProblem, COC_RULES, isValidIsoDate, parseAmount, type ImportStaffRow } from '@leave/shared';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A number cell: undefined when blank, NaN when not a number. "57,165" reads as 57165. */
export function num(value: string | undefined): number | undefined {
  const n = parseAmount(value);
  return n === null ? NaN : n;
}

export const yes = (value: string | undefined) => /^(y|yes|true|1|x|✓)$/i.test((value ?? '').trim());
const no = (value: string | undefined) => /^(n|no|false|0)$/i.test((value ?? '').trim());

/** Excel dates come as "2026-10-31", "10/31/2026" or "October 31, 2026". '' when blank. */
export function toIsoDate(value: string | undefined): string {
  const text = (value ?? '').trim();
  if (text === '') {
    return '';
  }
  if (isValidIsoDate(text)) {
    return text;
  }
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (us) {
    const iso = `${us[3]}-${us[1]?.padStart(2, '0')}-${us[2]?.padStart(2, '0')}`;
    return isValidIsoDate(iso) ? iso : 'invalid';
  }
  const ms = Date.parse(`${text} 12:00 UTC`);
  if (Number.isNaN(ms)) {
    return 'invalid';
  }
  return new Date(ms).toISOString().slice(0, 10);
}

/** By code, then full name, then the start of the name (4 letters or more). */
export function findDivision(divisions: readonly Division[], value: string): Division | undefined {
  const wanted = value.trim().toLowerCase();
  if (wanted === '') {
    return undefined;
  }
  const letters = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
  return (
    divisions.find((d) => d.code.toLowerCase() === wanted) ??
    divisions.find((d) => d.name.toLowerCase() === wanted) ??
    divisions.find((d) => wanted.length >= 4 && letters(d.name).startsWith(letters(wanted)))
  );
}

export interface CheckedRow {
  email: string;
  name: string;
  problems: string[];
  division: Division | undefined;
  cos: boolean;
  type: string;
  vl: number | undefined;
  sl: number | undefined;
  coc: number | undefined;
  asOf: string;
  schedule: string;
  hasBalance: boolean;
  /** Days of this year's SPL, forced leave and wellness left on the "as of" date (HR's summary). */
  splLeft: number | undefined;
  flLeft: number | undefined;
  wellnessLeft: number | undefined;
}

export function checkRow(
  row: ImportStaffRow,
  index: number,
  prev: Employee | undefined,
  divisions: readonly Division[],
  seen: Set<string>,
  today?: string,
): CheckedRow {
  const problems: string[] = [];
  const email = (row.email ?? '').trim().toLowerCase();
  const name = [row.firstName, row.lastName].filter(Boolean).join(' ') || email || `Row ${index + 2}`;
  if (!EMAIL.test(email)) {
    problems.push('missing or invalid email');
  } else if (seen.has(email)) {
    problems.push('email appears twice in the file');
  }
  seen.add(email);
  if (prev?.removedAt)
    problems.push('this email belongs to a removed account (restore it under People first)');
  if (!prev && !(row.lastName ?? '').trim()) problems.push('missing last name');
  if (!prev && !(row.firstName ?? '').trim()) problems.push('missing first name');
  const division = row.division?.trim() ? findDivision(divisions, row.division) : undefined;
  if (row.division?.trim() && !division) problems.push(`unknown division "${row.division}"`);
  if (!prev && !division) problems.push('missing division');
  // No position is fine (Ace's choice, unlike GAS): staff fill in their position and salary under My profile.
  const type = (row.employmentType ?? '').trim().toUpperCase();
  const cos = type.startsWith('COS') || type.includes('CONTRACT');
  const vl = num(row.vlBalance);
  const sl = num(row.slBalance);
  const coc = num(row.cocHours);
  const asOf = toIsoDate(row.asOf);
  if (Number.isNaN(vl) || (vl ?? 0) < 0) problems.push('VL balance is not a number');
  if (Number.isNaN(sl) || (sl ?? 0) < 0) problems.push('SL balance is not a number');
  if (Number.isNaN(coc) || (coc ?? 0) < 0) problems.push('COC hours is not a number');
  const hasBalance = vl !== undefined || sl !== undefined;
  if (hasBalance && cos) problems.push('COS staff have no VL/SL balance');
  if (hasBalance && !asOf) problems.push('VL/SL balance needs an "as of" date');
  const splLeft = num(row.splLeft);
  const flLeft = num(row.flLeft);
  const wellnessLeft = num(row.wellnessLeft);
  const yearly: [number | undefined, number, string][] = [
    [splLeft, 3, 'SPL left'],
    [flLeft, 5, 'Forced leave left'],
    [wellnessLeft, 5, 'Wellness left'],
  ];
  for (const [value, max, label] of yearly) {
    if (Number.isNaN(value) || (value ?? 0) < 0 || (value ?? 0) > max) {
      problems.push(`${label} should be a number from 0 to ${max}`);
    } else if (value !== undefined && !hasBalance) {
      problems.push(`${label} needs the VL/SL balance and "as of" date in the same row`);
    }
  }
  if (asOf === 'invalid') problems.push(`"as of" date "${row.asOf}" is not a date`);
  else if (asOf !== '' && today !== undefined) {
    const bad = asOfProblem(asOf, today);
    if (bad !== null) problems.push(bad);
  }
  if ((coc ?? 0) > COC_RULES.balanceCapHours) {
    problems.push(`COC hours is over the ${COC_RULES.balanceCapHours}-hour limit`);
  }
  if ((row.soloParent ?? '').trim() !== '' && !yes(row.soloParent) && !no(row.soloParent)) {
    problems.push(`solo parent "${row.soloParent}" should be yes or no`);
  }
  const schedule = (row.schedule ?? '').trim().toLowerCase();
  const known = ['comp', 'skel', 'reg', 'stan'].some((start) => schedule.startsWith(start));
  if (schedule && !known) {
    problems.push(`unknown schedule "${row.schedule}" (use compressed or skeletal)`);
  }
  return {
    email,
    name,
    problems,
    division,
    cos,
    type,
    vl,
    sl,
    coc,
    asOf,
    schedule,
    hasBalance,
    splLeft,
    flLeft,
    wellnessLeft,
  };
}
