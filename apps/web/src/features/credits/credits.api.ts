/*
 * API calls for leave credits: your own balances and COC, HR's list of everyone's credits, COC
 * entries, late/undertime, and the weekly work schedules.
 */
import type {
  CocDto,
  CreditsDto,
  SaveCocInput,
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
  list: ['credits', 'list'] as const,
  coc: (employeeId: string) => ['credits', 'coc', employeeId] as const,
  tardiness: (employeeId: string) => ['credits', 'tardiness', employeeId] as const,
  week: (week: string) => ['schedules', week] as const,
};

export const getMyCredits = () => apiFetch<CreditsDto>('/credits/me');
export const getMyCoc = () => apiFetch<CocDto[]>('/credits/me/coc');
export const getCredits = () => apiFetch<CreditsDto[]>('/credits');
export const saveCredits = (employeeId: string, input: SaveCreditsInput) =>
  apiFetch<CreditsDto[]>(`/credits/${employeeId}`, { method: 'PUT', body: input });

export const getCoc = (employeeId: string) => apiFetch<CocDto[]>(`/credits/${employeeId}/coc`);
export const saveCoc = (employeeId: string, input: SaveCocInput) =>
  apiFetch<CocDto[]>(`/credits/${employeeId}/coc`, { method: 'POST', body: input });
export const deleteCoc = (entryId: string) =>
  apiFetch<CocDto[]>(`/credits/coc/${entryId}`, { method: 'DELETE' });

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
