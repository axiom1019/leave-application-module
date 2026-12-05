/*
 * "Loading…" while a list or page is on its way, or what went wrong if it failed (as in the GAS app).
 */
import { ErrorNote } from './ErrorNote';

export function Loading({ error }: { error?: unknown }) {
  if (error) {
    return <ErrorNote error={error} />;
  }
  return (
    <div className="spinner" role="status">
      Loading…
    </div>
  );
}
