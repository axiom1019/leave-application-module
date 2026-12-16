/*
 * API calls for the HR and administrator pages: staff, divisions, holidays, OIC assignments and
 * settings, the audit log, plus /bootstrap (settings, holidays and today's date, which the leave form needs).
 */
import type {
  AuditDto,
  BootstrapDto,
  DivisionDto,
  EmployeeDto,
  HolidayDto,
  OicDto,
  SaveDivisionInput,
  SaveEmployeeInput,
  SaveHolidayInput,
  SaveMyProfileInput,
  SaveOicInput,
  SettingsDto,
  SettingsInput,
} from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const adminKeys = {
  bootstrap: ['bootstrap'] as const,
  employees: ['employees'] as const,
  divisions: ['divisions'] as const,
  holidays: ['holidays'] as const,
  oic: ['oic'] as const,
  settings: ['settings'] as const,
  audit: ['audit'] as const,
};

export const getBootstrap = () => apiFetch<BootstrapDto>('/bootstrap');

export const getEmployees = () => apiFetch<EmployeeDto[]>('/employees');
export function saveEmployee(employeeId: string | undefined, input: SaveEmployeeInput): Promise<EmployeeDto> {
  if (employeeId === undefined) {
    return apiFetch<EmployeeDto>('/employees', { method: 'POST', body: input });
  }
  return apiFetch<EmployeeDto>(`/employees/${employeeId}`, { method: 'PUT', body: input });
}
/** Remove (soft delete) an account, or restore a removed one. */
export const removeEmployee = (employeeId: string, restore: boolean) =>
  apiFetch<EmployeeDto>(`/employees/${employeeId}/${restore ? 'restore' : 'remove'}`, { method: 'POST' });
export const saveMyProfile = (input: SaveMyProfileInput) =>
  apiFetch<EmployeeDto>('/profile', { method: 'PUT', body: input });

export const getDivisions = () => apiFetch<DivisionDto[]>('/divisions');
export function saveDivision(divisionId: string | undefined, input: SaveDivisionInput): Promise<DivisionDto> {
  if (divisionId === undefined) {
    return apiFetch<DivisionDto>('/divisions', { method: 'POST', body: input });
  }
  return apiFetch<DivisionDto>(`/divisions/${divisionId}`, { method: 'PUT', body: input });
}

export const getHolidays = () => apiFetch<HolidayDto[]>('/holidays');
export const saveHoliday = (input: SaveHolidayInput) =>
  apiFetch<HolidayDto[]>('/holidays', { method: 'POST', body: input });
export const deleteHoliday = (date: string) =>
  apiFetch<HolidayDto[]>(`/holidays/${date}`, { method: 'DELETE' });

export const getOic = () => apiFetch<OicDto[]>('/oic');
export const saveOic = (input: SaveOicInput) => apiFetch<OicDto[]>('/oic', { method: 'POST', body: input });
export const deleteOic = (id: string) => apiFetch<OicDto[]>(`/oic/${id}`, { method: 'DELETE' });

export const getSettings = () => apiFetch<SettingsDto>('/settings');
export const saveSettings = (input: SettingsInput) =>
  apiFetch<SettingsDto>('/settings', { method: 'PUT', body: input });

export const getAudit = (limit: number) => apiFetch<AuditDto[]>(`/audit?limit=${limit}`);
