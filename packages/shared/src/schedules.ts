/*
 * HR's weekly work schedule page: pick a week, set each person to standard or compressed.
 * The rules for counting leave days under these schedules are in scheduleRules.ts.
 */
import { z } from 'zod';
import { WORK_SCHEDULES, type WorkSchedule } from './constants';
import { id, monday } from './schemaParts';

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
  usual: WorkSchedule;
  schedule: WorkSchedule;
  /** True when this week's schedule was set for this very week (not carried over). */
  setThisWeek: boolean;
}
