/*
 * API call for the leave calendar (docs/api.md, "Calendar and import").
 */
import type { LeaveCalendarDto } from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const calendarKeys = { month: (month: string) => ['calendar', month] as const };

export const getCalendar = (month: string) =>
  apiFetch<LeaveCalendarDto>(`/calendar?month=${encodeURIComponent(month)}`);
