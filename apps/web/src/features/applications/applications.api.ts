/*
 * API calls for leave applications (see docs/api.md, "Leave applications"). Every call that changes
 * an application answers with the application as it is now, so the page can show it straight away.
 */
import type {
  ApplicationDetail,
  ApplicationSummary,
  FileLeaveInput,
  RecordPaperInput,
  SignInput,
} from '@leave/shared';
import { apiFetch } from '../../lib/api';

export const applicationKeys = {
  all: ['applications'] as const,
  one: (id: string) => ['applications', 'one', id] as const,
};

export function fileLeave(input: FileLeaveInput): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>('/applications', { method: 'POST', body: input });
}

export function getMine(): Promise<ApplicationSummary[]> {
  return apiFetch<ApplicationSummary[]>('/applications/mine');
}

export function getInbox(): Promise<ApplicationSummary[]> {
  return apiFetch<ApplicationSummary[]>('/applications/inbox');
}

export function listAll(filters: { status: string; year: string }): Promise<ApplicationSummary[]> {
  const query = new URLSearchParams();
  if (filters.status) {
    query.set('status', filters.status);
  }
  if (filters.year) {
    query.set('year', filters.year);
  }
  return apiFetch<ApplicationSummary[]>(`/applications?${query.toString()}`);
}

export function getApplication(id: string): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>(`/applications/${encodeURIComponent(id)}`);
}

function act(id: string, action: string, body: unknown = {}): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>(`/applications/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body,
  });
}

export const sign = (id: string, input: SignInput) => act(id, 'sign', input);
export const recordPaper = (id: string, input: RecordPaperInput) => act(id, 'paper-signature', input);
export const withdraw = (id: string) => act(id, 'withdraw');
export const cancel = (id: string, reason: string) => act(id, 'cancel', reason ? { reason } : {});
export const fileByHr = (id: string, remarks: string) => act(id, 'file', remarks ? { remarks } : {});
export const centralOffice = (id: string, decision: 'APPROVED' | 'DISAPPROVED', remarks: string) =>
  act(id, 'central-office', remarks ? { decision, remarks } : { decision });

/** The printable form with every signature so far. */
export function getForm(id: string): Promise<{ html: string; fileName: string }> {
  return apiFetch<{ html: string; fileName: string }>(`/applications/${encodeURIComponent(id)}/form`);
}

/** The same form as a PDF file: the browser downloads it straight from this address. */
export function pdfUrl(id: string): string {
  return `/api/applications/${encodeURIComponent(id)}/pdf`;
}
