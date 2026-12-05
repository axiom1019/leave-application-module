/*
 * AppError: the one error class the API throws on purpose. It carries a code from @leave/shared
 * (e.g. 'NOT_FOUND') and a message that is safe to show the user. The error handler turns it into
 * the right HTTP status and JSON body, so routes and services never build error responses by hand.
 *
 *   throw new AppError('NOT_FOUND', 'That application does not exist.');
 *   throw new AppError('VALIDATION', 'That code is wrong.', [{ path: 'code', message: 'Wrong code' }]);
 */
import { ERROR_HTTP_STATUS, type ErrorCode, type FieldError } from '@leave/shared';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  /** Which form fields to mark, when the error is about the user's input. */
  readonly fields: FieldError[];

  constructor(code: ErrorCode, message: string, fields: FieldError[] = []) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_HTTP_STATUS[code];
    this.fields = fields;
  }
}
