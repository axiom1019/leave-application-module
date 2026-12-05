/*
 * The leave calendar (HR and the Regional Director): one month, staff by division down the side,
 * working days across, filled in from the applications.
 */
import { z } from 'zod';
import type { EmploymentType } from './constants';
import type { ApplicationSummary } from './applications';
import { month } from './schemaParts';

/** GET /api/calendar?month=YYYY-MM */
export const calendarQuery = z.object({ month });

type CalendarApplication = Pick<
  ApplicationSummary,
  | 'applicationId'
  | 'leaveType'
  | 'leaveTypeLabel'
  | 'inclusiveDates'
  | 'workingDays'
  | 'status'
  | 'statusLabel'
  | 'filedOn'
>;

export interface LeaveCalendarDto {
  /** 'YYYY-MM'. */
  month: string;
  /** Monday to Friday of the month; holidays carry their name. */
  days: { date: string; holiday: string }[];
  people: {
    employeeId: string;
    /** "LASTNAME, Firstname M." */
    name: string;
    position: string;
    divisionId: string;
    divisionCode: string;
    divisionName: string;
    employmentType: EmploymentType;
    isActive: boolean;
    /** One entry per working day on leave in the month. */
    days: { date: string; applicationId: string; half: boolean }[];
  }[];
  /** The applications behind the entries, for the pop-up. */
  applications: Record<string, CalendarApplication>;
}
