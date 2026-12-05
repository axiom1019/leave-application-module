/*
 * API calls for your specimen signature (docs/api.md, "Printing and signatures").
 */
import type { MySignatureDto } from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const signatureKeys = { mine: ['signatures', 'me'] as const };

export const getMySignature = () => apiFetch<MySignatureDto>('/signatures/me');

export const saveMySignature = (pngBase64: string) =>
  apiFetch<{ ok: true }>('/signatures/me', { method: 'PUT', body: { pngBase64 } });
