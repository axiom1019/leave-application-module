/*
 * Holidays HR enters. Leave days that fall on a holiday are not counted as working days.
 */
import { z } from 'zod';
import { isoDate, text } from './schemaParts';

export const saveHolidayInput = z.object({ date: isoDate, name: text(120).min(1, 'Required') });
export type SaveHolidayInput = z.infer<typeof saveHolidayInput>;

export interface HolidayDto {
  date: string;
  name: string;
}
