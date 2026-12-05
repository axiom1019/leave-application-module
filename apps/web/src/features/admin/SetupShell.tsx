/*
 * The Setup page frame, as in the GAS app: one "Setup" heading with tabs for divisions, holidays, the
 * OIC Regional Director, settings and the audit log. Each tab is its own address here, so a tab can be
 * bookmarked. The Regional Director sees only the OIC tab; ADMIN also sees "Import from GAS".
 */
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { useAuth } from '../auth/useAuth';

const TABS: { to: string; label: string; who: 'hr' | 'hrOrRd' | 'admin' }[] = [
  { to: '/admin/divisions', label: 'Divisions', who: 'hr' },
  { to: '/admin/holidays', label: 'Holidays', who: 'hr' },
  { to: '/admin/oic', label: 'OIC Regional Director', who: 'hrOrRd' },
  { to: '/admin/settings', label: 'Settings', who: 'hr' },
  { to: '/admin/audit', label: 'Audit log', who: 'hr' },
  { to: '/admin/import-gas', label: 'Import from GAS', who: 'admin' },
];

interface SetupShellProps {
  /** Buttons for this tab, such as "Add holiday". */
  actions?: ReactNode;
  children: ReactNode;
}

export function SetupShell({ actions, children }: SetupShellProps) {
  const { me } = useAuth();
  const roles = me?.employee.roles ?? [];
  const admin = roles.includes('ADMIN');
  const hr = admin || roles.includes('HR');
  const rd = roles.includes('REGIONAL_DIRECTOR');
  const visible = TABS.filter((tab) => (tab.who === 'admin' ? admin : tab.who === 'hr' ? hr : hr || rd));
  return (
    <AppShell
      title="Setup"
      description="Divisions and their chiefs, holidays, the OIC Regional Director, and how the system works."
      actions={actions}
    >
      <nav className="subtabs" aria-label="Setup">
        {visible.map((tab) => (
          <NavLink key={tab.to} to={tab.to}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      {children}
    </AppShell>
  );
}
