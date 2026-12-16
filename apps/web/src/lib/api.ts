/*
 * The one way the web app calls the API. Every feature's <feature>.api.ts uses apiFetch, which
 * always sends the sign-in cookie, adds the CSRF token on writes, and turns any failure into an
 * ApiError with the code and message the server sent.
 */
import type { ApiErrorBody, FieldError } from '@leave/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly fields: FieldError[];

  constructor(status: number, code: string, message: string, requestId?: string, fields: FieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.fields = fields;
  }
}

// The CSRF token lives only in memory, never in localStorage, so other scripts can't read it later.
// useAuth (features/auth) sets it after every sign-in and clears it on sign-out.
let csrfToken: string | null = null;
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/*
 * Saves still waiting for the server. A second identical save (a double click, or clicking again
 * because the page is slow) gets the first one's answer instead of being sent again.
 */
const inFlight = new Map<string, Promise<unknown>>();
const busyListeners = new Set<(count: number) => void>();

/** Calls `listener` with the number of saves running; returns a function that stops listening. */
export function onSavingChange(listener: (count: number) => void): () => void {
  busyListeners.add(listener);
  return () => {
    busyListeners.delete(listener);
  };
}

function tellSaving(): void {
  for (const listener of busyListeners) {
    listener(inFlight.size);
  }
}

/** Calls /api/<path>. Pass `body` as a plain object; it is sent as JSON. */
export function apiFetch<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  if (!WRITE_METHODS.has(method)) {
    return send<T>(path, options);
  }
  const key = `${method} ${path} ${JSON.stringify(options.body ?? null)}`;
  const running = inFlight.get(key);
  if (running !== undefined) {
    return running as Promise<T>;
  }
  const request = send<T>(path, options).finally(() => {
    inFlight.delete(key);
    tellSaving();
  });
  inFlight.set(key, request);
  tellSaving();
  return request;
}

async function send<T>(path: string, options: { method?: string; body?: unknown }): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (WRITE_METHODS.has(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'HTTP_ERROR',
      error?.message ?? `Request failed (${response.status}).`,
      error?.requestId,
      error?.fields ?? [],
    );
  }
  return body as T;
}
