/*
 * API calls for the health feature. Each feature has one .api.ts file with only its own calls.
 */
import { APP_NAME, type HealthDto } from '@leave/shared';
import { ApiError, apiFetch } from '../../lib/api';

export async function getHealth(): Promise<HealthDto> {
  try {
    return await apiFetch<HealthDto>('/health');
  } catch (error) {
    // 503 means the API is running but can't reach the database: show that instead of an error.
    if (error instanceof ApiError && error.status === 503) {
      return { status: 'degraded', database: 'unavailable', app: APP_NAME, environment: '', time: '' };
    }
    throw error;
  }
}
