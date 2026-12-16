/*
 * The side menu, in the GAS app's order and words: only the pages this person may use. For ADMIN, the
 * Supervising AO and the RD the leave calendar comes first (it is their home page) and My leave is /mine. Setup holds
 * divisions, holidays, the OIC, settings and the audit log, as GAS's Setup tabs did.
 */
import {
  BarChart3,
  Calendar,
  ClipboardList,
  Clock,
  FileClock,
  Fingerprint,
  Inbox,
  LayoutGrid,
  List,
  PenLine,
  Settings,
  Upload,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Me } from '@leave/shared';

export interface MenuItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Other addresses that belong to this item (it shows as the current page there too). */
  also?: string[];
  count?: number;
}

/**
 * ADMIN, the Supervising AO and the Regional Director open on the leave calendar (their dashboard, Ace's
 * choice); everyone else opens on My leave. Someone with several roles gets the calendar if any matches.
 */
export function calendarIsHome(me: Me): boolean {
  return me.employee.roles.some((r) => r === 'ADMIN' || r === 'SUPERVISING_AO' || r === 'REGIONAL_DIRECTOR');
}

export function menuFor(me: Me): MenuItem[] {
  const roles = me.employee.roles;
  const hr = roles.includes('HR') || roles.includes('ADMIN');
  const rd = roles.includes('REGIONAL_DIRECTOR');
  const sao = roles.includes('SUPERVISING_AO');
  const dashboard = calendarIsHome(me);
  const items: MenuItem[] = dashboard
    ? [
        { to: '/', label: 'Leave calendar', icon: LayoutGrid, also: ['/hr/calendar'] },
        { to: '/mine', label: 'My leave', icon: Calendar, also: ['/file', '/credits'] },
      ]
    : [{ to: '/', label: 'My leave', icon: Calendar, also: ['/file', '/mine', '/credits'] }];
  items.push({ to: '/dtr', label: 'My DTR', icon: FileClock });
  if (me.isSignatory || me.inboxCount > 0) {
    items.push({ to: '/inbox', label: 'For my action', icon: Inbox, count: me.inboxCount });
  }
  if (hr) {
    items.push({ to: '/hr/applications', label: 'All applications', icon: List });
  }
  if (!dashboard && (hr || rd || sao)) {
    items.push({ to: '/hr/calendar', label: 'Leave calendar', icon: LayoutGrid });
  }
  if (hr || roles.includes('SUPERVISING_AO')) {
    items.push({ to: '/hr/credits', label: 'Leave credits', icon: BarChart3 });
  }
  if (hr) {
    items.push({ to: '/hr/schedules', label: 'Work schedules', icon: Clock });
    items.push({ to: '/hr/biometrics', label: 'Upload biometrics', icon: Fingerprint });
    items.push({ to: '/hr/attendance', label: 'Attendance summary', icon: ClipboardList });
    items.push({ to: '/admin/employees', label: 'People', icon: Users });
    items.push({ to: '/hr/import', label: 'Import staff', icon: Upload });
  }
  if (hr || rd) {
    const setup = hr ? '/admin/divisions' : '/admin/oic';
    const pages = ['/admin/divisions', '/admin/holidays', '/admin/oic', '/admin/settings', '/admin/audit'];
    items.push({ to: setup, label: 'Setup', icon: Settings, also: [...pages, '/admin/import-gas'] });
  }
  items.push({ to: '/signature', label: 'My e-signature', icon: PenLine });
  items.push({ to: '/profile', label: 'My profile', icon: User });
  return items;
}

/** The item for this address: an exact match, or the item whose pages start with it. */
export function currentItem(items: MenuItem[], pathname: string): MenuItem | undefined {
  return items.find(
    (item) =>
      item.to === pathname ||
      (item.to !== '/' && pathname.startsWith(`${item.to}/`)) ||
      item.also?.includes(pathname),
  );
}
