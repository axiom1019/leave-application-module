/*
 * CSV as Excel and Google Sheets save it, and back.
 */
import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';

describe('csv', () => {
  it('reads quoted cells, doubled quotes, semicolons, CRLF and a byte order mark', () => {
    expect(parseCsv('\uFEFFName,Salary\r\n"Dela Cruz, Juan","57,165"\r\n\r\n')).toEqual([
      ['Name', 'Salary'],
      ['Dela Cruz, Juan', '57,165'],
    ]);
    expect(parseCsv('a;b\n"say ""hi""";2')).toEqual([
      ['a', 'b'],
      ['say "hi"', '2'],
    ]);
  });

  it('writes what it reads', () => {
    const rows = [
      ['No.', 'Name'],
      [1, 'DELA CRUZ, Juan "JD"'],
    ];
    expect(toCsv(rows)).toBe('"No.","Name"\r\n"1","DELA CRUZ, Juan ""JD"""');
    expect(parseCsv(toCsv(rows))).toEqual([
      ['No.', 'Name'],
      ['1', 'DELA CRUZ, Juan "JD"'],
    ]);
  });
});
