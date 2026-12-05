/*
 * API calls for the health feature. Each feature has one .api.ts file with only its own calls.
 */
import type { HealthDto } from '@leave/shared';
import { apiFetch } from '../../lib/api';

export function getHealth(): Promise<HealthDto> {
  return apiFetch<HealthDto>('/health');
}
