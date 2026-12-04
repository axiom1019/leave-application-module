/*
 * OIC Regional Director assignments: who may sign for the Regional Director, and on which dates.
 * The Regional Director names them; the OIC can sign only on those dates.
 */
import { z } from 'zod';
import { id, isoDate, text } from './schemaParts';

export const saveOicInput = z
  .object({ employeeId: id, startDate: isoDate, endDate: isoDate, remarks: text(200).optional() })
  .refine((value) => value.endDate >= value.startDate, {
    path: ['endDate'],
    message: 'End date is before the start date',
  });
export type SaveOicInput = z.infer<typeof saveOicInput>;

export interface OicDto {
  assignmentId: string;
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  remarks: string;
  createdBy: string;
}
