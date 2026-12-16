/*
 * Stops a double click (or a second click while the first save is still running) from saving the
 * same entry twice. The caller looks for an identical entry made in the last two minutes.
 */
import { AppError } from './errors';

export const DOUBLE_SAVE_WINDOW_MS = 2 * 60_000;

/** The earliest createdAt that still counts as "just saved". */
export function doubleSaveSince(): Date {
  return new Date(Date.now() - DOUBLE_SAVE_WINDOW_MS);
}

export function refuseDoubleSave(what: string): never {
  throw new AppError(
    'CONFLICT',
    `This ${what} was already saved a moment ago (the button was clicked twice). Check the list before adding it again.`,
  );
}
