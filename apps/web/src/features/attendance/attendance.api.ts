/*
 * API calls for the biometric upload (docs/api.md, "Attendance").
 */
import type {
  AttendanceUploadDto,
  AttendanceUploadResult,
  DtrDto,
  UploadAttendanceInput,
} from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const attendanceKeys = {
  uploads: ['attendance', 'uploads'] as const,
};

export const uploadAttendance = (input: UploadAttendanceInput) =>
  apiFetch<AttendanceUploadResult>('/attendance/upload', { method: 'POST', body: input });

export const getUploads = () => apiFetch<AttendanceUploadDto[]>('/attendance/uploads');

export const dtrKeys = {
  month: (who: string, month: string) => ['dtr', who, month] as const,
};

/** who = 'me' or an employee id (HR). */
export const getDtr = (who: string, month: string) =>
  apiFetch<DtrDto>(`/dtr/${encodeURIComponent(who)}?month=${month}`);
