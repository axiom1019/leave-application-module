/*
 * Calls the Apps Script relay (gas-relay/), which sends email and keeps files in Drive as the region10
 * account. Each request is signed: HMAC-SHA256 of `${ts}.${payload}` with the shared secret, so only this
 * server can use the relay, and the relay refuses old or repeated requests.
 * The server calls the plain /macros/s/<id>/exec address: fine server to server (no browser, no Google
 * sign-in). People use the dhsud.gov.ph form of GAS links instead.
 */
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { env, fromRepoRoot } from '../../config/env';

export class RelayError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RelayError';
  }
}

export interface RelayOptions {
  url: string;
  secret: string;
  fetcher?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

/** The signed body for one request. */
export function signedBody(secret: string, request: Record<string, unknown>, ts: number): string {
  const payload = JSON.stringify(request);
  const sig = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
  return JSON.stringify({ payload, ts, sig });
}

export class RelayClient {
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;
  private readonly timeoutMs: number;

  constructor(private readonly options: RelayOptions) {
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  /** Runs one action. Tries once more on a network error or a 5xx; an answer of ok:false is final. */
  async call<T extends object>(action: string, fields: Record<string, unknown> = {}): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= 2; attempt++) {
      let response: Response;
      try {
        response = await this.fetcher(this.options.url, {
          method: 'POST',
          // Apps Script answers a POST with a redirect to the result; fetch follows it.
          redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          // The nonce makes every request unique, so the relay's replay check never refuses a real one.
          body: signedBody(this.options.secret, { action, nonce: randomUUID(), ...fields }, this.now()),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        lastError = error;
        continue;
      }
      if (response.status >= 500) {
        lastError = new RelayError('UNAVAILABLE', `The relay answered HTTP ${response.status}`);
        continue;
      }
      let body: { ok?: unknown; error?: { code?: unknown; message?: unknown } } & Record<string, unknown>;
      try {
        body = (await response.json()) as typeof body;
      } catch {
        throw new RelayError('BAD_ANSWER', `The relay did not answer with JSON (HTTP ${response.status})`);
      }
      if (body.ok !== true) {
        const code = typeof body.error?.code === 'string' ? body.error.code : 'FAILED';
        const message = typeof body.error?.message === 'string' ? body.error.message : 'The relay refused';
        throw new RelayError(code, message);
      }
      return body as T;
    }
    throw lastError instanceof Error
      ? lastError
      : new RelayError('UNAVAILABLE', 'The relay could not be reached');
  }
}

let client: RelayClient | null = null;

/** The relay set in .env. */
export function relay(): RelayClient {
  if (client === null) {
    const secret =
      env.APPS_SCRIPT_RELAY_SECRET_FILE !== ''
        ? readFileSync(fromRepoRoot(env.APPS_SCRIPT_RELAY_SECRET_FILE), 'utf8').trim()
        : env.APPS_SCRIPT_RELAY_SECRET;
    client = new RelayClient({ url: env.APPS_SCRIPT_RELAY_URL, secret });
  }
  return client;
}
