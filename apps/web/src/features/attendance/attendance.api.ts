/*
 * API calls for the biometric upload, the DTR and Travel Orders / Locator Slips (docs/api.md, "Attendance").
 */
import type {
  AttendanceSummaryRow,
  AttendanceUploadDto,
  CorrectDayInput,
  AttendanceUploadResult,
  DtrDto,
  DtrHalf,
  SendTardinessResult,
  SaveTravelMarkInput,
  TravelMarkDto,
  UploadAttendanceInput,
} from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const attendanceKeys = {
  uploads: ['attendance', 'uploads'] as const,
  summary: (month: string) => ['dtr', 'summary', month] as const,
};

export const uploadAttendance = (input: UploadAttendanceInput) =>
  apiFetch<AttendanceUploadResult>('/attendance/upload', { method: 'POST', body: input });

export const getUploads = () => apiFetch<AttendanceUploadDto[]>('/attendance/uploads');

export const dtrKeys = {
  all: ['dtr'] as const,
  month: (who: string, month: string) => ['dtr', who, month] as const,
};

/** who = 'me' or an employee id (HR). */
export const getDtr = (who: string, month: string) =>
  apiFetch<DtrDto>(`/dtr/${encodeURIComponent(who)}?month=${month}`);

/** CS Form 48 as printable HTML; `half` picks the quincena for COS/JO (regular staff get the month). */
export const getDtrForm = (who: string, month: string, half: DtrHalf) =>
  apiFetch<{ html: string; fileName: string }>(
    `/dtr/${encodeURIComponent(who)}/form?month=${month}&half=${half}`,
  );

export const dtrPdfUrl = (who: string, month: string, half: DtrHalf) =>
  `/api/dtr/${encodeURIComponent(who)}/pdf?month=${month}&half=${half}`;

/** who = 'me' or an employee id (HR). */
export const addTravelMark = (who: string, input: SaveTravelMarkInput) =>
  apiFetch<TravelMarkDto>(`/dtr/${encodeURIComponent(who)}/marks`, { method: 'POST', body: input });

export const removeTravelMark = (markId: string) =>
  apiFetch<void>(`/dtr/marks/${encodeURIComponent(markId)}`, { method: 'DELETE' });

/** HR: correct a day's punches (blank = no punch). */
export const correctDay = (employeeId: string, date: string, input: CorrectDayInput) =>
  apiFetch<void>(`/attendance/days/${encodeURIComponent(employeeId)}/${date}`, {
    method: 'PUT',
    body: input,
  });

export const getSummary = (month: string) =>
  apiFetch<AttendanceSummaryRow[]>(`/attendance/summary?month=${month}`);

export const sendTardiness = (month: string) =>
  apiFetch<SendTardinessResult>('/attendance/tardiness', { method: 'POST', body: { month } });
