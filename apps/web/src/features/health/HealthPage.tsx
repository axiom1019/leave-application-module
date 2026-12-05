/*
 * The start page for now. It asks the API "are you running, and can you reach the database?" and shows
 * the answer. The real home page replaces it once sign-in exists (Phase 3).
 */
import { APP_NAME } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { useHealth } from './useHealth';

export function HealthPage() {
  const health = useHealth();

  let statusText: string;
  let statusColour: string;
  if (health.isPending) {
    statusText = 'Checking the API…';
    statusColour = 'text-muted';
  } else if (health.isError) {
    statusText = `The API is not answering: ${health.error.message}`;
    statusColour = 'text-danger';
  } else if (health.data.database !== 'ok') {
    statusText = 'The API is running, but it cannot reach the database. Is `npm run db:up` running?';
    statusColour = 'text-danger';
  } else {
    statusText = `API and database are running (${health.data.environment}, ${health.data.time} Manila time)`;
    statusColour = 'text-green-700';
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4">
      <p className="text-sm font-medium uppercase tracking-wide text-muted">DHSUD Region X</p>
      <h1 className="text-2xl font-semibold sm:text-3xl">{APP_NAME}</h1>
      <p className={statusColour} role="status">
        {statusText}
      </p>
      <div>
        <Button variant="secondary" onClick={() => void health.refetch()}>
          Check again
        </Button>
      </div>
    </main>
  );
}
