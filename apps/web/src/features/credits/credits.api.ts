/*
 * API calls for leave credits: your own balances and COC, HR's list of everyone's credits, COC
 * entries, late/undertime, and the weekly work schedules.
 */
import type {
  ApplicationSummary,
  CocCertificateDto,
  CocDto,
  CreditHistoryDto,
  CreditsDto,
  OfficeHoursDto,
  SaveCocInput,
  SaveOfficeHoursInput,
  SaveCreditsInput,
  SaveTardinessInput,
  SaveWeekSchedulesInput,
  TardinessDto,
  WeekScheduleRow,
} from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const creditKeys = {
  all: ['credits'] as const,
  mine: ['credits', 'me'] as const,
  myCoc: ['credits', 'me', 'coc'] as const,
  myHistory: ['credits', 'me', 'history'] as const,
  history: (employeeId: string) => ['credits', 'history', employeeId] as const,
  applied: (employeeId: string) => ['credits', 'applied', employeeId] as const,
  list: ['credits', 'list'] as const,
  coc: (employeeId: string) => ['credits', 'coc', employeeId] as const,
  myCertificates: ['credits', 'me', 'certificates'] as const,
  certificates: (employeeId: string) => ['credits', 'certificates', employeeId] as const,
  tardiness: (employeeId: string) => ['credits', 'tardiness', employeeId] as const,
  week: (week: string) => ['schedules', week] as const,
  officeHours: ['schedules', 'office-hours'] as const,
};

export const getOfficeHours = () => apiFetch<OfficeHoursDto[]>('/schedules/office-hours');
export const saveOfficeHours = (input: SaveOfficeHoursInput) =>
  apiFetch<OfficeHoursDto[]>('/schedules/office-hours', { method: 'POST', body: input });
export const removeOfficeHours = (memoId: string) =>
  apiFetch<OfficeHoursDto[]>(`/schedules/office-hours/${encodeURIComponent(memoId)}`, { method: 'DELETE' });

export const getMyCredits = () => apiFetch<CreditsDto>('/credits/me');
export const getMyCoc = () => apiFetch<CocDto[]>('/credits/me/coc');
/** Transaction details: every amount earned and deducted, with the balance after each. */
export const getMyCreditHistory = () => apiFetch<CreditHistoryDto[]>('/credits/me/history');
export const getCreditHistory = (employeeId: string) =>
  apiFetch<CreditHistoryDto[]>(`/credits/${employeeId}/history`);
/** Every leave the person applied for, whatever its status. */
export const getMyApplied = () => apiFetch<ApplicationSummary[]>('/applications/mine');
export const getApplied = (employeeId: string) =>
  apiFetch<ApplicationSummary[]>(`/credits/${employeeId}/applications`);
export const getCredits = () => apiFetch<CreditsDto[]>('/credits');
export const saveCredits = (employeeId: string, input: SaveCreditsInput) =>
  apiFetch<CreditsDto[]>(`/credits/${employeeId}`, { method: 'PUT', body: input });

export const getCoc = (employeeId: string) => apiFetch<CocDto[]>(`/credits/${employeeId}/coc`);
export const saveCoc = (employeeId: string, input: SaveCocInput) =>
  apiFetch<CocDto[]>(`/credits/${employeeId}/coc`, { method: 'POST', body: input });
export const deleteCoc = (entryId: string) =>
  apiFetch<CocDto[]>(`/credits/coc/${entryId}`, { method: 'DELETE' });

/** Certificates of COC Earned: your own, or anyone's for HR. */
export const getMyCertificates = () => apiFetch<CocCertificateDto[]>('/credits/me/coc-certificates');
export const getCertificates = (employeeId: string) =>
  apiFetch<CocCertificateDto[]>(`/credits/${employeeId}/coc-certificates`);
export const getCertificateForm = (employeeId: string, month: string) =>
  apiFetch<{ html: string; fileName: string }>(`/credits/${employeeId}/coc-certificates/${month}/form`);
/** The certificate as a PDF file: the browser downloads it straight from this address. */
export const certificatePdfUrl = (employeeId: string, month: string) =>
  `/api/credits/${employeeId}/coc-certificates/${month}/pdf`;

export const getTardiness = (employeeId: string) =>
  apiFetch<TardinessDto[]>(`/credits/${employeeId}/tardiness`);
export const saveTardiness = (employeeId: string, input: SaveTardinessInput) =>
  apiFetch<TardinessDto[]>(`/credits/${employeeId}/tardiness`, { method: 'POST', body: input });
export const deleteTardiness = (entryId: string) =>
  apiFetch<TardinessDto[]>(`/credits/tardiness/${entryId}`, { method: 'DELETE' });

export const getWeek = (week: string) => apiFetch<WeekScheduleRow[]>(`/schedules?week=${week}`);
export const saveWeek = (input: SaveWeekSchedulesInput) =>
  apiFetch<WeekScheduleRow[]>('/schedules', { method: 'PUT', body: input });

/** 2.5 → "2.5", 0.6250 → "0.625", whole numbers without decimals. */
export function days(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}
