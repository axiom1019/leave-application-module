/*
 * The frame around every signed-in page: the app name, a menu of the pages this person may use
 * (by role), and Sign out. On a phone the menu scrolls sideways under the title.
 */
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { APP_NAME, type Me } from '@leave/shared';
import { useAuth } from '../../features/auth/useAuth';
import { Button } from '../ui/Button';

interface MenuItem {
  to: string;
  label: string;
}

/** The pages in the menu, by what the person does. */
export function menuFor(me: Me): MenuItem[] {
  const roles = me.employee.roles;
  const hr = roles.includes('HR') || roles.includes('ADMIN');
  const items: MenuItem[] = [{ to: '/', label: 'Home' }];
  if (me.canFile) {
    items.push({ to: '/file', label: 'File leave' });
  }
  items.push({ to: '/mine', label: 'My applications' });
  items.push({ to: '/credits', label: 'My credits' });
  if (me.isSignatory || hr) {
    const count = me.inboxCount > 0 ? ` (${me.inboxCount})` : '';
    items.push({ to: '/inbox', label: `Inbox${count}` });
  }
  if (hr) {
    items.push({ to: '/hr/applications', label: 'All applications' });
  }
  if (hr || roles.includes('REGIONAL_DIRECTOR')) {
    items.push({ to: '/hr/calendar', label: 'Leave calendar' });
  }
  if (hr || roles.includes('SUPERVISING_AO')) {
    items.push({ to: '/hr/credits', label: 'Leave credits' });
  }
  if (hr) {
    items.push({ to: '/hr/schedules', label: 'Schedules' });
    items.push({ to: '/hr/import', label: 'Import staff' });
    items.push({ to: '/admin/employees', label: 'Staff' });
    items.push({ to: '/admin/divisions', label: 'Divisions' });
    items.push({ to: '/admin/holidays', label: 'Holidays' });
  }
  if (hr || roles.includes('REGIONAL_DIRECTOR')) {
    items.push({ to: '/admin/oic', label: 'OIC' });
  }
  if (hr) {
    items.push({ to: '/admin/settings', label: 'Settings' });
    items.push({ to: '/admin/audit', label: 'Audit log' });
  }
  if (roles.includes('ADMIN')) {
    items.push({ to: '/admin/import-gas', label: 'Import from GAS' });
  }
  items.push({ to: '/signature', label: 'My signature' });
  items.push({ to: '/profile', label: 'My profile' });
  return items;
}

export function AppShell({ title, children }: { title: string; children: ReactNode }) {
  const { me, signOut } = useAuth();
  if (me === null) {
    return null;
  }
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted uppercase">DHSUD Region 10</p>
            <p className="text-lg font-semibold">{APP_NAME}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted sm:inline">{me.employee.fullName}</span>
            <Button variant="secondary" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
              {signOut.isPending ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
        <nav aria-label="Main menu" className="mx-auto max-w-5xl overflow-x-auto px-2">
          <ul className="flex gap-1 whitespace-nowrap">
            {menuFor(me).map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-block border-b-2 px-3 py-2 text-sm ${
                      isActive
                        ? 'border-brand font-medium text-brand'
                        : 'border-transparent text-muted hover:text-ink'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </main>
    </div>
  );
}
