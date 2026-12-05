/*
 * API calls for sign-in (see docs/api.md). Every sign-in answers with the same SessionDto as /me,
 * so the page can show the signed-in person straight away.
 */
import type { DevPersonDto, SessionDto } from '@leave/shared';
import { apiFetch } from '../../lib/api';

export function getSession(): Promise<SessionDto> {
  return apiFetch<SessionDto>('/auth/me');
}

export function signInWithGoogle(credential: string): Promise<SessionDto> {
  return apiFetch<SessionDto>('/auth/google', { method: 'POST', body: { credential } });
}

export function requestCode(email: string): Promise<{ sent: true }> {
  return apiFetch<{ sent: true }>('/auth/code/request', { method: 'POST', body: { email } });
}

export function verifyCode(email: string, code: string): Promise<SessionDto> {
  return apiFetch<SessionDto>('/auth/code/verify', { method: 'POST', body: { email, code } });
}

export function signOut(): Promise<void> {
  return apiFetch<void>('/auth/sign-out', { method: 'POST' });
}

/** Development only. */
export function getDevPeople(): Promise<DevPersonDto[]> {
  return apiFetch<DevPersonDto[]>('/auth/dev/people');
}

/** Development only. */
export function devSignInAs(key: string): Promise<SessionDto> {
  return apiFetch<SessionDto>('/auth/dev/sign-in-as', { method: 'POST', body: { key } });
}
