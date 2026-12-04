/*
 * The error codes the API can send back, and the shape of an error response.
 * The server's AppError uses these codes, and the web app reads them to show the right message,
 * so both sides always agree on what went wrong.
 */

export const ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION',
  'CONFLICT',
  'NOT_FOUND',
  'STALE_VERSION',
  'BUSY',
  'RATE_LIMITED',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** The HTTP status that goes with each code. */
export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION: 400,
  CONFLICT: 409,
  NOT_FOUND: 404,
  // Someone else changed the record after you opened it (the "version" no longer matches).
  STALE_VERSION: 409,
  BUSY: 503,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** One field that failed validation, e.g. { path: 'details.location', message: 'Choose ...' }. */
export interface FieldError {
  path: string;
  message: string;
}

/** Every error response from the API has exactly this body. */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    fields?: FieldError[];
  };
}
