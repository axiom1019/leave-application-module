/*
 * HR's weekly work schedule page: pick a week, set each person to standard or compressed.
 * The rules for counting leave days under these schedules are in scheduleRules.ts.
 */
import { z } from 'zod';
import { WORK_SCHEDULES, type PersonSchedule } from './constants';
import { id, isoDate, monday, text } from './schemaParts';

/** GET /api/schedules?week=YYYY-MM-DD (a Monday) */
export const weekQuery = z.object({ week: monday });

/** PUT /api/schedules */
export const saveWeekSchedulesInput = z.object({
  week: monday,
  changes: z.array(z.object({ employeeId: id, schedule: z.enum(WORK_SCHEDULES) })).max(500),
});
export type SaveWeekSchedulesInput = z.infer<typeof saveWeekSchedulesInput>;

/** One person's work schedule for a week. */
export interface WeekScheduleRow {
  employeeId: string;
  employeeName: string;
  divisionName: string;
  /** Short name (e.g. AFD), for tables on small screens. */
  divisionCode: string;
  usual: PersonSchedule;
  schedule: PersonSchedule;
  /** True when this week's schedule was set for this very week (not carried over). */
  setThisWeek: boolean;
}

/**
 * POST /api/schedules/office-hours: a Central Office memo, 8:00 AM to 5:00 PM for everyone on these
 * dates (at most 31 days). DELETE /api/schedules/office-hours/:id removes it.
 */
export const saveOfficeHoursInput = z
  .object({ dateFrom: isoDate, dateTo: isoDate, memo: text(120).min(1, 'Type the memo number or subject') })
  .refine((v) => v.dateTo >= v.dateFrom, {
    message: 'The last day is before the first day',
    path: ['dateTo'],
  })
  .refine((v) => (Date.parse(v.dateTo) - Date.parse(v.dateFrom)) / 86400000 <= 30, {
    message: 'At most 31 days per memo',
    path: ['dateTo'],
  });
export type SaveOfficeHoursInput = z.infer<typeof saveOfficeHoursInput>;

export interface OfficeHoursDto {
  id: string;
  dateFrom: string;
  dateTo: string;
  memo: string;
  createdAt: string;
}
