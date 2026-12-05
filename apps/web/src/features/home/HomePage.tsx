/*
 * The home page: who is signed in, anything waiting for them, and a card for each page they may use
 * (the same list as the menu, from AppShell's menuFor).
 */
import { Link } from 'react-router-dom';
import { ROLE_LABELS } from '@leave/shared';
import { AppShell, menuFor } from '../../components/layout/AppShell';
import { useAuth } from '../auth/useAuth';

export function HomePage() {
  const { me } = useAuth();
  if (me === null) {
    return null;
  }
  const employee = me.employee;
  const roleText = employee.roles.map((role) => ROLE_LABELS[role]).join(', ') || 'Staff';
  const cards = menuFor(me).filter((item) => item.to !== '/');

  return (
    <AppShell title={`Hello, ${employee.firstName}`}>
      <section className="rounded-lg border border-line bg-white p-5" aria-label="Signed in">
        <p className="text-base" role="status">
          Signed in as <strong>{employee.fullName}</strong> ({roleText})
        </p>
        <p className="mt-1 text-sm text-muted">
          {employee.position}, {employee.divisionName}
        </p>
        {me.isOicToday && <p className="mt-2 text-sm">You are today's OIC Regional Director.</p>}
        {!me.canFile && <p className="mt-2 text-sm text-danger">{me.cannotFileReason}</p>}
        {me.inboxCount > 0 && (
          <p className="mt-2 text-sm">
            <Link to="/inbox" className="font-medium text-brand underline">
              {me.inboxCount} application{me.inboxCount === 1 ? ' is' : 's are'} waiting for your signature.
            </Link>
          </p>
        )}
      </section>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              className="block rounded-lg border border-line bg-white p-4 font-medium hover:border-brand focus-visible:outline-2 focus-visible:outline-focus"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
