/*
 * Refuses a request with a null character (written %00 in an address, \u0000 in JSON) anywhere in it.
 * PostgreSQL text can't hold one, so without this check it would end as a server error. app.ts uses it
 * on every /api request; a route that reads its own body must add it again after reading.
 */
import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors';

const NULL_CHARACTER = '\0';

/** The place of the first text (or field name) with a null character, like "entries.0.name", or null. */
function findNullCharacter(root: unknown): string | null {
  // A list instead of recursion, so deeply nested JSON can't overflow the call stack.
  const waiting: { value: unknown; path: string }[] = [{ value: root, path: '' }];
  for (let item = waiting.pop(); item !== undefined; item = waiting.pop()) {
    const { value, path } = item;
    if (typeof value === 'string' && value.includes(NULL_CHARACTER)) {
      return path;
    }
    if (typeof value === 'object' && value !== null) {
      for (const [key, child] of Object.entries(value)) {
        if (key.includes(NULL_CHARACTER)) {
          return path;
        }
        // Only text and nested values can hold one; skipping the rest keeps big uploads fast.
        if (typeof child === 'string' ? child.includes(NULL_CHARACTER) : typeof child === 'object') {
          waiting.push({ value: child, path: path === '' ? key : `${path}.${key}` });
        }
      }
    }
  }
  return null;
}

export const refuseNullCharacters: RequestHandler = (req, _res, next) => {
  const field = findNullCharacter(req.query) ?? findNullCharacter(req.body);
  if (field !== null || req.originalUrl.includes('%00')) {
    throw new AppError(
      'VALIDATION',
      'Some of the text has a hidden character that is not allowed. Type it again instead of pasting it.',
      field ? [{ path: field, message: 'This has a hidden character that is not allowed.' }] : [],
    );
  }
  next();
};
