/*
 * Reading the biometric device's attendance report: the old .xls format and its columns.
 * The names here are made up; never put a real report in the repo (it is public).
 */
import { describe, expect, it } from 'vitest';
import { deviceDate, deviceTime, readBiometricTable } from './attendance';
import { readXls, XlsReadError } from './xls';

/** Builds a tiny BIFF2 .xls like the ZKTeco software saves: BOF, one LABEL record per cell, EOF. */
export function makeXls(table: string[][]): Uint8Array {
  const parts: number[] = [];
  const record = (type: number, data: number[]) => {
    parts.push(type & 0xff, type >> 8, data.length & 0xff, data.length >> 8, ...data);
  };
  record(0x0809, [0, 0, 0x10, 0, 0, 0]);
  table.forEach((row, r) =>
    row.forEach((text, c) => {
      if (text !== '') {
        const chars = [...text].map((ch) => ch.charCodeAt(0));
        record(0x0004, [r & 0xff, r >> 8, c & 0xff, c >> 8, 0, 0, 0, chars.length, ...chars]);
      }
    }),
  );
  record(0x000a, []);
  return new Uint8Array(parts);
}

const HEADER = [
  'Emp No.',
  'AC-No.',
  'No.',
  'Name',
  'Auto-Assign',
  'Date',
  'Timetable',
  'On duty',
  'Off duty',
  'Clock In',
  'Clock Out',
];
const line = (acNo: string, name: string, date: string, tt: string, cin: string, cout: string) => [
  '900',
  acNo,
  '',
  name,
  '',
  date,
  tt,
  '09:00',
  '12:00',
  cin,
  cout,
];

describe('readXls', () => {
  it('reads text cells, keeps Ñ, and fills gaps with blanks', () => {
    const bytes = makeXls([
      ['A', '', 'C'],
      ['', 'JUAN DELA PEÑA'],
    ]);
    expect(readXls(bytes)).toEqual([
      ['A', '', 'C'],
      ['', 'JUAN DELA PEÑA', ''],
    ]);
  });

  it('reads BIFF2 numbers', () => {
    const f = new DataView(new ArrayBuffer(8));
    f.setFloat64(0, 380, true);
    const num = [...new Uint8Array(f.buffer)];
    const bytes = new Uint8Array([
      0x09,
      0x00,
      4,
      0,
      2,
      0,
      0x10,
      0,
      0x03,
      0x00,
      15,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      ...num,
      0x0a,
      0,
      0,
      0,
    ]);
    expect(readXls(bytes)).toEqual([['', '380']]);
  });

  it('asks for a CSV when the file is a newer Excel file, and refuses other files', () => {
    expect(() => readXls(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))).toThrow(/Save As → CSV/);
    expect(() => readXls(new TextEncoder().encode('hello'))).toThrow(XlsReadError);
  });

  it('notices a cut-off file', () => {
    const bytes = makeXls([['ABCDEF']]);
    expect(() => readXls(bytes.subarray(0, 20))).toThrow(/cut off/);
  });
});

describe('readBiometricTable', () => {
  it('turns Morning and Afternoon rows into AM and PM half-days', () => {
    const table = readXls(
      makeXls([
        HEADER,
        line('4', 'JUAN DELA PEÑA', '27/11/2026', 'Morning', '07:40', '12:05'),
        line('4', 'JUAN DELA PEÑA', '27/11/2026', 'Afternoon', '12:42', ''),
        ['', '', '', '', '', '', '', '', '', '', ''],
      ]),
    );
    expect(readBiometricTable(table)).toEqual({
      problems: [],
      rows: [
        {
          line: 2,
          acNo: '4',
          name: 'JUAN DELA PEÑA',
          date: '2026-11-27',
          part: 'AM',
          clockIn: '07:40',
          clockOut: '12:05',
        },
        {
          line: 3,
          acNo: '4',
          name: 'JUAN DELA PEÑA',
          date: '2026-11-27',
          part: 'PM',
          clockIn: '12:42',
          clockOut: '',
        },
      ],
    });
  });

  it('reports bad lines and keeps the good ones', () => {
    const result = readBiometricTable([
      HEADER,
      line('4', 'A', '31/02/2026', 'Morning', '07:40', ''),
      line('', 'B', '01/12/2026', 'Night', '7:5', ''),
      line('5', 'C', '1/12/2026', 'Afternoon', '13:01', '17:02'),
    ]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ acNo: '5', date: '2026-12-01', part: 'PM' });
    expect(result.problems).toEqual([
      'Line 2: date "31/02/2026" is not day/month/year',
      'Line 3: no AC-No.; timetable "Night" is not Morning or Afternoon; clock in "7:5" is not a time',
    ]);
  });

  it('says so when the file is not the attendance report', () => {
    expect(readBiometricTable([['Name', 'Email']]).problems[0]).toMatch(/AC-No/);
  });

  it('reads dates day first and times with or without a leading zero', () => {
    expect(deviceDate('05/12/2026')).toBe('2026-12-05');
    expect(deviceDate('2026-12-05')).toBeNull();
    expect(deviceTime('7:05')).toBe('07:05');
    expect(deviceTime('24:00')).toBeNull();
    expect(deviceTime(' ')).toBe('');
  });
});
