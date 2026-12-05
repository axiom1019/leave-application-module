/*
 * Calendar days travel as 'YYYY-MM-DD' text (Manila dates) but PostgreSQL DATE columns come back as
 * JavaScript Dates at UTC midnight. These two helpers convert between them, so no other file has to.
 */

/** '2026-12-07' → the Date the database stores for that calendar day. */
export function dayToDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/** A DATE column value → '2026-12-07'. */
export function dateToDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
