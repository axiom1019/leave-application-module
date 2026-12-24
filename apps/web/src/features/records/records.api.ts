/*
 * API calls for 201 files (docs/api.md, "201 files"). `who` is 'me' or an employee id.
 */
import type {
  PersonalDto,
  RecordDto,
  RecordSummaryDto,
  SaveEligibilityInput,
  SaveServiceEntryInput,
  UploadDocumentInput,
} from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const recordKeys = {
  all: ['records'] as const,
  list: ['records', 'list'] as const,
  one: (who: string) => ['records', 'one', who] as const,
};

const base = (who: string) => `/records/${encodeURIComponent(who)}`;

export const getRecords = () => apiFetch<RecordSummaryDto[]>('/records');
export const getRecord = (who: string) => apiFetch<RecordDto>(base(who));
export const savePersonal = (who: string, input: PersonalDto) =>
  apiFetch<void>(`${base(who)}/personal`, { method: 'PUT', body: input });

/** Adds a line, or changes the one with this id. */
export const saveServiceEntry = (who: string, entryId: string | null, input: SaveServiceEntryInput) =>
  entryId === null
    ? apiFetch<void>(`${base(who)}/service`, { method: 'POST', body: input })
    : apiFetch<void>(`${base(who)}/service/${entryId}`, { method: 'PUT', body: input });
export const removeServiceEntry = (who: string, entryId: string) =>
  apiFetch<void>(`${base(who)}/service/${entryId}`, { method: 'DELETE' });

export const saveEligibility = (who: string, eligibilityId: string | null, input: SaveEligibilityInput) =>
  eligibilityId === null
    ? apiFetch<void>(`${base(who)}/eligibilities`, { method: 'POST', body: input })
    : apiFetch<void>(`${base(who)}/eligibilities/${eligibilityId}`, { method: 'PUT', body: input });
export const removeEligibility = (who: string, eligibilityId: string) =>
  apiFetch<void>(`${base(who)}/eligibilities/${eligibilityId}`, { method: 'DELETE' });

export const uploadDocument = (who: string, input: UploadDocumentInput) =>
  apiFetch<void>(`${base(who)}/documents`, { method: 'POST', body: input });
export const removeDocument = (documentId: string) =>
  apiFetch<void>(`/records/documents/${documentId}`, { method: 'DELETE' });
export const documentUrl = (documentId: string) => `/api/records/documents/${documentId}/file`;
