/*
 * The columns of the "Import staff and credits" spreadsheet and the headings each may go by, ported
 * from the GAS app's ImportPage. Turns a parsed CSV into rows for POST /api/import/staff.
 */
import { toCsv, type ImportStaffRow } from '@leave/shared';

type Key = keyof ImportStaffRow;

export const COLUMNS: { key: Key; header: string; aliases: string[] }[] = [
  { key: 'lastName', header: 'Last name', aliases: ['last name', 'lastname', 'surname', 'last'] },
  { key: 'firstName', header: 'First name', aliases: ['first name', 'firstname', 'given name', 'first'] },
  {
    key: 'middleName',
    header: 'Middle name',
    aliases: ['middle name', 'middlename', 'middle', 'mi', 'middle initial'],
  },
  { key: 'email', header: 'Email', aliases: ['email', 'email address', 'e-mail', 'govmail'] },
  {
    key: 'division',
    header: 'Division',
    aliases: ['division', 'office', 'unit', 'office/division', 'office/department'],
  },
  { key: 'position', header: 'Position', aliases: ['position', 'designation', 'position title'] },
  { key: 'salary', header: 'Salary', aliases: ['salary', 'monthly salary', 'basic salary'] },
  {
    key: 'employmentType',
    header: 'Employment (Regular or COS)',
    aliases: ['employment (regular or cos)', 'employment', 'employment type', 'status', 'type'],
  },
  {
    key: 'vlBalance',
    header: 'VL balance',
    aliases: ['vl balance', 'vl', 'vacation leave', 'vacation leave balance', 'vacation'],
  },
  {
    key: 'slBalance',
    header: 'SL balance',
    aliases: ['sl balance', 'sl', 'sick leave', 'sick leave balance', 'sick'],
  },
  { key: 'asOf', header: 'Balance as of', aliases: ['balance as of', 'as of', 'as of date', 'date'] },
  {
    key: 'schedule',
    header: 'Schedule (skeletal or compressed)',
    aliases: ['schedule (skeletal or compressed)', 'schedule', 'work schedule'],
  },
  {
    key: 'soloParent',
    header: 'Solo parent (yes/no)',
    aliases: ['solo parent (yes/no)', 'solo parent', 'solo'],
  },
  { key: 'cocHours', header: 'COC hours', aliases: ['coc hours', 'coc', 'cto hours', 'cto'] },
  {
    key: 'splLeft',
    header: 'SPL left',
    aliases: ['spl left', 'spl', 'special privilege leave', 'special leave'],
  },
  {
    key: 'flLeft',
    header: 'Forced leave left',
    aliases: ['forced leave left', 'fl left', 'forced leave', 'mandatory leave', 'ml', 'fl'],
  },
  { key: 'wellnessLeft', header: 'Wellness left', aliases: ['wellness left', 'wellness', 'wellness leave'] },
];

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** The header row names the columns; unknown headings are listed and ignored. */
export function toRows(table: string[][]): { rows: ImportStaffRow[]; unknown: string[] } {
  const [head, ...body] = table;
  if (head === undefined) {
    return { rows: [], unknown: [] };
  }
  const keys = head.map((h) => COLUMNS.find((c) => c.aliases.includes(norm(h)))?.key);
  const unknown = head.filter((h, i) => h.trim() !== '' && keys[i] === undefined);
  const rows = body.map((cells) => {
    const row: ImportStaffRow = {};
    keys.forEach((key, i) => {
      const value = cells[i]?.trim();
      if (key !== undefined && value) {
        row[key] = value;
      }
    });
    return row;
  });
  return { rows, unknown };
}

export function templateCsv(): string {
  const sample = [
    'Dela Cruz',
    'Juan',
    'Santos',
    'juan.delacruz@dhsud.gov.ph',
    'AFD',
    'Administrative Officer II',
    '35,000',
    'Regular',
    '12.5',
    '10.25',
    '2026-11-30',
    'skeletal',
    'no',
    '',
    '3',
    '5',
    '5',
  ];
  return `${toCsv([COLUMNS.map((c) => c.header), sample])}\r\n`;
}
