/*
 * Small zod building blocks that the feature schemas reuse: trimmed text with a length limit, a real
 * calendar date, an id, an email address, a Monday, and a month. Writing them once keeps every
 * form's checks (and error messages) the same.
 */
import { z } from 'zod';
import { isValidIsoDate } from './dates';

/** Text trimmed of spaces, at most `max` characters. */
export function text(max: number) {
  return z.string().trim().max(max);
}

/** A real calendar date written 'YYYY-MM-DD'. */
export const isoDate = z.string().refine(isValidIsoDate, 'Use a valid date');

/** A record id, as sent in a URL or a body. */
export const id = z.string().trim().min(1).max(64);

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address');

/** A date that falls on a Monday (weekly schedules start on Mondays). */
export const monday = isoDate.refine(
  (date) => new Date(`${date}T00:00:00Z`).getUTCDay() === 1,
  'Choose a Monday',
);

/** A month written 'YYYY-MM'. */
export const month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/, 'Choose a month');

/** The record version the person last saw; a save is refused if someone changed it since. */
export const version = z.number().int().nonnegative();
