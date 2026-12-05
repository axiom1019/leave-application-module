/*
 * The home page for now: who is signed in, with which roles, and a Sign out button. Phase 4 and later
 * add the real menu (file leave, my applications, inbox, HR pages) here.
 */
import { APP_NAME, ROLE_LABELS } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../auth/useAuth';

export function HomePage() {
  const { me, signOut } = useAuth();
  if (me === null) {
    return null;
  }
  const employee = me.employee;
  const roleText = employee.roles.map((role) => ROLE_LABELS[role]).join(', ') || 'Staff';

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium tracking-wide text-muted uppercase">DHSUD Region 10</p>
          <h1 className="text-2xl font-semibold">{APP_NAME}</h1>
        </div>
        <Button variant="secondary" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          {signOut.isPending ? 'Signing out…' : 'Sign out'}
        </Button>
      </header>

      <section className="rounded-lg border border-line bg-white p-5" aria-label="Signed in">
        <p className="text-base" role="status">
          Signed in as <strong>{employee.fullName}</strong> ({roleText})
        </p>
        <p className="mt-1 text-sm text-muted">
          {employee.position}, {employee.divisionName}
        </p>
        {me.isOicToday && <p className="mt-2 text-sm">You are today's OIC Regional Director.</p>}
        {!me.canFile && <p className="mt-2 text-sm text-danger">{me.cannotFileReason}</p>}
      </section>
    </main>
  );
}
