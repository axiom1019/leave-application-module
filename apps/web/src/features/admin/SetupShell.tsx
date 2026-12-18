/*
 * The Setup page frame, as in the GAS app: one "Setup" heading with tabs for divisions, holidays, the
 * OIC Regional Director, settings and the audit log. Each tab is its own address here, so a tab can be
 * bookmarked. The Regional Director sees only the OIC tab; ADMIN also sees "Import from GAS".
 */
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { isLeaveOfficer, roleSet, seesSchedules } from '@leave/shared';
import { useAuth } from '../auth/useAuth';

type Who = 'adminOrViewer' | 'schedules' | 'oic' | 'admin';
const TABS: { to: string; label: string; who: Who }[] = [
  { to: '/admin/divisions', label: 'Divisions', who: 'adminOrViewer' },
  { to: '/admin/holidays', label: 'Holidays', who: 'schedules' },
  { to: '/admin/oic', label: 'OIC Regional Director', who: 'oic' },
  { to: '/admin/settings', label: 'Settings', who: 'adminOrViewer' },
  { to: '/admin/audit', label: 'Audit log', who: 'adminOrViewer' },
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
  const r = roleSet(roles);
  const admin = roles.includes('ADMIN');
  const adminOrViewer = admin || roles.includes('VIEWER');
  const sees: Record<Who, boolean> = {
    admin,
    adminOrViewer,
    schedules: seesSchedules(r),
    oic: adminOrViewer || roles.includes('REGIONAL_DIRECTOR') || isLeaveOfficer(r),
  };
  const visible = TABS.filter((tab) => sees[tab.who]);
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
