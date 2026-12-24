/*
 * The side menu: only the pages this person may use, in groups now that the app is a whole HRIS
 * (Me, Leave, Attendance, Admin). Someone who only sees their own pages gets no group headings. For
 * ADMIN, the Supervising AO and the RD the leave calendar is the home page, so the Leave group comes
 * first and My leave is /mine. Setup holds divisions, holidays, the OIC, settings and the audit log,
 * as GAS's Setup tabs did.
 */
import {
  BarChart3,
  Calendar,
  ClipboardList,
  Clock,
  FileClock,
  Fingerprint,
  FolderLock,
  FolderOpen,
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
import {
  isLeaveOfficer,
  isRecordsOfficer,
  roleSet,
  seesDtr,
  seesLeave,
  seesSchedules,
  type Me,
} from '@leave/shared';

export interface MenuItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Other addresses that belong to this item (it shows as the current page there too). */
  also?: string[];
  count?: number;
  /** The heading this item sits under. */
  group: MenuGroup;
}

export type MenuGroup = 'Me' | 'Leave' | 'Attendance' | 'Admin';

/**
 * ADMIN, the Supervising AO and the Regional Director open on the leave calendar (their dashboard, Ace's
 * choice); everyone else opens on My leave. Someone with several roles gets the calendar if any matches.
 */
export function calendarIsHome(me: Me): boolean {
  return me.employee.roles.some((r) => r === 'ADMIN' || r === 'SUPERVISING_AO' || r === 'REGIONAL_DIRECTOR');
}

export function menuFor(me: Me): MenuItem[] {
  const roles = me.employee.roles;
  const r = roleSet(roles);
  const isAdmin = roles.includes('ADMIN');
  const rd = roles.includes('REGIONAL_DIRECTOR');
  const sao = roles.includes('SUPERVISING_AO');
  const dashboard = calendarIsHome(me);

  const mine: MenuItem[] = [
    dashboard
      ? { to: '/mine', label: 'My leave', icon: Calendar, also: ['/file', '/credits'], group: 'Me' }
      : { to: '/', label: 'My leave', icon: Calendar, also: ['/file', '/mine', '/credits'], group: 'Me' },
    { to: '/dtr', label: 'My DTR', icon: FileClock, group: 'Me' },
  ];
  if (me.isSignatory || me.inboxCount > 0) {
    mine.push({ to: '/inbox', label: 'For my action', icon: Inbox, count: me.inboxCount, group: 'Me' });
  }
  mine.push({ to: '/signature', label: 'My e-signature', icon: PenLine, group: 'Me' });
  mine.push({ to: '/records', label: 'My 201 file', icon: FolderOpen, group: 'Me' });
  mine.push({ to: '/profile', label: 'My profile', icon: User, group: 'Me' });

  const leave: MenuItem[] = [];
  if (dashboard) {
    leave.push({
      to: '/',
      label: 'Leave calendar',
      icon: LayoutGrid,
      also: ['/hr/calendar'],
      group: 'Leave',
    });
  } else if (seesLeave(r) || rd || sao) {
    leave.push({ to: '/hr/calendar', label: 'Leave calendar', icon: LayoutGrid, group: 'Leave' });
  }
  if (seesLeave(r)) {
    leave.push({ to: '/hr/applications', label: 'All applications', icon: List, group: 'Leave' });
  }
  if (seesLeave(r) || sao) {
    leave.push({ to: '/hr/credits', label: 'Leave credits', icon: BarChart3, group: 'Leave' });
  }
  if (seesSchedules(r)) {
    leave.push({ to: '/hr/schedules', label: 'Work schedules', icon: Clock, group: 'Leave' });
  }

  const attendance: MenuItem[] = seesDtr(r)
    ? [
        { to: '/hr/biometrics', label: 'Upload biometrics', icon: Fingerprint, group: 'Attendance' },
        { to: '/hr/attendance', label: 'Attendance summary', icon: ClipboardList, group: 'Attendance' },
      ]
    : [];

  const admin: MenuItem[] = [];
  if (isRecordsOfficer(r)) {
    admin.push({ to: '/hr/records', label: '201 files', icon: FolderLock, group: 'Admin' });
  }
  // People and Import staff are the system administrator's alone (Ace, 2026-12-18).
  if (isAdmin) {
    admin.push({ to: '/admin/employees', label: 'People', icon: Users, group: 'Admin' });
    admin.push({ to: '/hr/import', label: 'Import staff', icon: Upload, group: 'Admin' });
  }
  const viewer = roles.includes('VIEWER');
  if (isAdmin || viewer || rd || isLeaveOfficer(r) || seesSchedules(r)) {
    const setup =
      isAdmin || viewer ? '/admin/divisions' : seesSchedules(r) ? '/admin/holidays' : '/admin/oic';
    const pages = ['/admin/divisions', '/admin/holidays', '/admin/oic', '/admin/settings', '/admin/audit'];
    admin.push({
      to: setup,
      label: 'Setup',
      icon: Settings,
      also: [...pages, '/admin/import-gas'],
      group: 'Admin',
    });
  }

  return dashboard
    ? [...leave, ...mine, ...attendance, ...admin]
    : [...mine, ...leave, ...attendance, ...admin];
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
