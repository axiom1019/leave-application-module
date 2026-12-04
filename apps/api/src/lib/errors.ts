/*
 * AppError: the one error class the API throws on purpose. It carries a code from @leave/shared
 * (e.g. 'NOT_FOUND') and a message that is safe to show the user. The error handler turns it into
 * the right HTTP status and JSON body, so routes and services never build error responses by hand.
 *
 *   throw new AppError('NOT_FOUND', 'That application does not exist.');
 */
import { ERROR_HTTP_STATUS, type ErrorCode } from '@leave/shared';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_HTTP_STATUS[code];
  }
}
