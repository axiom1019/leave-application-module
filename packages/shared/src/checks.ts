/*
 * Sense checks shared by the forms and the API, so a typo can't turn into a wrong balance, an
 * impossible DTR or a nonsense printout. Same rules as the GAS app's shared/checks.ts.
 */

/** A leave card "as of" date: not in the future, and not older than the leave card can be. */
export const AS_OF_MAX_YEARS_BACK = 3;

export function asOfProblem(asOf: string, today: string): string | null {
  if (asOf > today) {
    return 'The "as of" date is in the future. Use the date of the last entry on the leave card.';
  }
  const earliest = `${Number(today.slice(0, 4)) - AS_OF_MAX_YEARS_BACK}${today.slice(4, 10)}`;
  if (asOf < earliest) {
    return `The "as of" date is more than ${AS_OF_MAX_YEARS_BACK} years ago. Use the latest entry on the leave card.`;
  }
  return null;
}

/** Overtime on one day can't be more than this. */
export const MAX_OVERTIME_HOURS_PER_DAY = 16;

/** A number typed in a form or a spreadsheet: "1,250.5" is fine, "abc" or "12abc" is not (null). */
export function parseAmount(value: string | undefined): number | undefined | null {
  const text = (value ?? '').trim().replace(/,/g, '');
  if (text === '') {
    return undefined;
  }
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * A day's four times must run in order: AM in < AM out <= PM in < PM out (blanks are skipped).
 * Morning times must be before 1:00 PM and afternoon ones after 11:00 AM, so a time typed in the
 * wrong box (17:00 as AM in) is caught.
 */
export function dayTimesProblem(t: {
  amIn: string;
  amOut: string;
  pmIn: string;
  pmOut: string;
}): string | null {
  if (t.amIn && minutes(t.amIn) >= 13 * 60) {
    return 'AM in must be in the morning (before 1:00 PM).';
  }
  if (t.amOut && minutes(t.amOut) >= 15 * 60) {
    return 'AM out must be before 3:00 PM.';
  }
  if (t.pmIn && minutes(t.pmIn) < 11 * 60) {
    return 'PM in must be after 11:00 AM.';
  }
  if (t.pmOut && minutes(t.pmOut) < 12 * 60) {
    return 'PM out must be in the afternoon or evening.';
  }
  const filled = (
    [
      ['AM in', t.amIn],
      ['AM out', t.amOut],
      ['PM in', t.pmIn],
      ['PM out', t.pmOut],
    ] as const
  ).filter(([, value]) => value !== '');
  for (let i = 1; i < filled.length; i++) {
    const [prevName, prev] = filled[i - 1]!;
    const [name, current] = filled[i]!;
    if (minutes(current) < minutes(prev)) {
      return `${name} (${current}) is earlier than ${prevName} (${prev}).`;
    }
  }
  return null;
}

/** A number of days typed on the leave form (7.A, 7.C): blank, or like 12.5. */
export function isDaysAmount(value: string): boolean {
  const text = value.replace(/,/g, '');
  return value === '' || (/^\d+(\.\d+)?$/.test(text) && Number(text) <= 9999);
}
