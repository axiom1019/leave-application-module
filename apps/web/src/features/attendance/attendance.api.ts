/*
 * API calls for the biometric upload (docs/api.md, "Attendance").
 */
import type { AttendanceUploadDto, AttendanceUploadResult, UploadAttendanceInput } from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const attendanceKeys = {
  uploads: ['attendance', 'uploads'] as const,
};

export const uploadAttendance = (input: UploadAttendanceInput) =>
  apiFetch<AttendanceUploadResult>('/attendance/upload', { method: 'POST', body: input });

export const getUploads = () => apiFetch<AttendanceUploadDto[]>('/attendance/uploads');
