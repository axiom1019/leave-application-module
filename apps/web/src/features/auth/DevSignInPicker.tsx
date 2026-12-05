/*
 * DEVELOPMENT ONLY: a small "Sign in as (dev)" list of the seeded test people, so you can try each role
 * without Google or email. LoginPage shows it only when import.meta.env.DEV is true (npm run dev:web),
 * and the API only has these routes in development, so it can never appear on the real server.
 */
import { useQuery } from '@tanstack/react-query';
import { ROLE_LABELS } from '@leave/shared';
import { getDevPeople } from './auth.api';

interface DevSignInPickerProps {
  onPick: (key: string) => void;
  busy: boolean;
}

export function DevSignInPicker({ onPick, busy }: DevSignInPickerProps) {
  const people = useQuery({ queryKey: ['dev-people'], queryFn: getDevPeople });

  return (
    <section className="rounded-md border border-dashed border-amber-400 bg-amber-50 p-3">
      <h2 className="text-sm font-semibold text-amber-900">Sign in as (dev)</h2>
      <p className="mt-1 text-xs text-amber-900">
        Only on your own computer. Test people from npm run db:seed.
      </p>
      {people.isError && <p className="mt-2 text-xs text-danger">Could not load the test people.</p>}
      <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {(people.data ?? []).map((person) => {
          const roleText = person.roles.map((role) => ROLE_LABELS[role]).join(', ') || 'Staff';
          return (
            <li key={person.key}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick(person.key)}
                className="w-full rounded px-2 py-2 text-left text-sm hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
              >
                <span className="font-mono font-semibold">{person.key}</span>{' '}
                <span className="text-ink">{person.name}</span>
                <span className="block text-xs text-muted">{roleText}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
