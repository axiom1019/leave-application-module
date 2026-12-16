/*
 * Late and undertime on the DTR: 7:00 start, lunch 12:00-1:00, out at 4:00 (skeletal) or 6:00 (compressed),
 * no grace period.
 */
import { describe, expect, it } from 'vitest';
import { dtrDay, halfDayLeavePart, hoursMinutes, type Punches } from './dtrRules';

const p = (
  amIn: string | null,
  amOut: string | null,
  pmIn: string | null,
  pmOut: string | null,
): Punches => ({
  amIn,
  amOut,
  pmIn,
  pmOut,
});

describe('dtrDay', () => {
  it('counts nothing for a full day on time', () => {
    expect(dtrDay(p('06:44', '12:04', '12:36', '16:01'), 'STANDARD', true, false)).toEqual({
      status: 'OK',
      lateMinutes: 0,
      undertimeMinutes: 0,
      late: false,
    });
  });

  it('has no grace period: 7:01 is one minute late, and 1:05 after lunch is five more', () => {
    expect(dtrDay(p('07:01', '12:00', '13:05', '16:00'), 'STANDARD', true, false)).toMatchObject({
      lateMinutes: 6,
      late: true,
    });
  });

  it('counts undertime before noon and before the end of the day', () => {
    expect(dtrDay(p('07:00', '11:50', '12:30', '15:30'), 'STANDARD', true, false).undertimeMinutes).toBe(40);
  });

  it('ends a compressed day at 6:00 PM', () => {
    expect(dtrDay(p('07:00', '12:00', '12:30', '17:03'), 'COMPRESSED', true, false).undertimeMinutes).toBe(
      57,
    );
    expect(dtrDay(p('07:00', '12:00', '12:30', '18:00'), 'COMPRESSED', true, false).undertimeMinutes).toBe(0);
  });

  it('tells absent, half-day absent, missing punch and not uploaded apart', () => {
    expect(dtrDay(p(null, null, null, null), 'STANDARD', true, false).status).toBe('ABSENT');
    expect(dtrDay(p('07:00', '12:00', null, null), 'STANDARD', true, false).status).toBe('HALF_ABSENT');
    expect(dtrDay(p('08:10', null, '12:17', '16:05'), 'STANDARD', true, false)).toMatchObject({
      status: 'INCOMPLETE',
      lateMinutes: 70,
    });
    expect(dtrDay(null, 'STANDARD', true, false).status).toBe('NOT_UPLOADED');
  });

  it('counts nothing on a day off or a holiday', () => {
    expect(dtrDay(p('07:30', '12:00', null, null), 'COMPRESSED', false, false)).toMatchObject({
      status: 'DAY_OFF',
      lateMinutes: 0,
    });
    expect(dtrDay(null, 'STANDARD', true, true).status).toBe('HOLIDAY');
  });
});

describe('hoursMinutes', () => {
  it('writes minutes as hours:minutes', () => {
    expect(hoursMinutes(75)).toBe('1:15');
    expect(hoursMinutes(6)).toBe('0:06');
    expect(hoursMinutes(0)).toBe('');
  });
});

describe('dtrDay with a Travel Order or Locator Slip', () => {
  it('counts a whole-day mark as travel, punches or not', () => {
    expect(dtrDay(null, 'STANDARD', true, false, { am: true, pm: true }).status).toBe('TRAVEL');
    expect(dtrDay(p(null, null, null, null), 'STANDARD', true, false, { am: true, pm: true })).toMatchObject({
      status: 'TRAVEL',
      lateMinutes: 0,
    });
  });

  it('ignores the half a locator slip covers and still counts the other half', () => {
    // Out on a morning locator slip, back at 1:10 PM, out at 4:00.
    expect(dtrDay(p(null, null, '13:10', '16:00'), 'STANDARD', true, false, { am: true, pm: false })).toEqual(
      {
        status: 'OK',
        lateMinutes: 10,
        undertimeMinutes: 0,
        late: true,
      },
    );
    // Afternoon slip, nothing after lunch: not half-day absent.
    expect(
      dtrDay(p('07:00', '12:00', null, null), 'STANDARD', true, false, { am: false, pm: true }).status,
    ).toBe('OK');
  });

  it('leaves holidays and days off as they are', () => {
    expect(dtrDay(null, 'STANDARD', false, false, { am: true, pm: true }).status).toBe('DAY_OFF');
  });
});

describe('dtrDay with approved leave', () => {
  it('shows a whole day of leave as LEAVE', () => {
    expect(dtrDay(null, 'STANDARD', true, false, { am: true, pm: true, by: 'LEAVE' }).status).toBe('LEAVE');
  });

  it('reads the half from the punches: no afternoon check-in = afternoon off, no morning check-out = morning off', () => {
    expect(halfDayLeavePart(p('07:00', '12:00', null, null))).toBe('PM');
    expect(halfDayLeavePart(p('07:00', '12:00', null, '16:00'))).toBe('PM');
    expect(halfDayLeavePart(p(null, null, '12:50', '16:00'))).toBe('AM');
    expect(halfDayLeavePart(p('12:50', null, null, '16:00'))).toBe('AM');
    expect(halfDayLeavePart(null)).toBe('AM');
  });

  it('takes an afternoon arrival filed as a morning clock-in as the afternoon check-in', () => {
    expect(dtrDay(p('13:05', null, null, '16:00'), 'STANDARD', true, false, { am: true, pm: false })).toEqual(
      {
        status: 'OK',
        lateMinutes: 5,
        undertimeMinutes: 0,
        late: true,
      },
    );
  });
});
