/*
 * The frame around every signed-in page, as in the GAS app: the sidebar (a pop-out drawer on phones),
 * a top bar with today's date and who is signed in, and the page header (title, a line about the
 * page, and its main button). Outside production a band says the data is for testing only.
 */
import { Menu } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_NAME, ROLE_LABELS } from '@leave/shared';
import { useAuth } from '../../features/auth/useAuth';
import { onSavingChange } from '../../lib/api';
import { currentItem, menuFor } from './menu';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  title: string;
  /** One line under the title saying what the page is for. */
  description?: ReactNode;
  /** The page's main button(s), shown on the right of the title. */
  actions?: ReactNode;
  children: ReactNode;
}

const todayLabel = () =>
  new Intl.DateTimeFormat('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date());

export function AppShell({ title, description, actions, children }: AppShellProps) {
  const { me, session, signOut } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(0);
  useEffect(() => onSavingChange(setSaving), []);

  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;
  }, [title]);
  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  if (me === null) {
    return null;
  }
  const items = menuFor(me);
  const current = currentItem(items, pathname);
  const environment = session.data?.environment ?? 'production';
  const person = me.employee;
  const initials = person.fullName
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const roleLine = [
    person.position || person.roles.map((r) => ROLE_LABELS[r]).join(', '),
    person.divisionName,
  ]
    .filter(Boolean)
    .join(' · ');
  const sidebar = {
    items,
    current,
    onSignOut: () => signOut.mutate(),
    signingOut: signOut.isPending,
  };

  return (
    <div className="shell">
      {environment !== 'production' && (
        <div className="env">
          {environment.toUpperCase()} environment · test data only. Records here are not official.
        </div>
      )}
      <div className="shell-body">
        <Sidebar {...sidebar} />
        {menuOpen && (
          <div className="drawer" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="drawer-scrim" onClick={() => setMenuOpen(false)} />
            <Sidebar {...sidebar} open onClose={() => setMenuOpen(false)} />
          </div>
        )}
        <div className="content">
          <header className="appbar">
            <button
              type="button"
              className="icon-btn menu-btn"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <p className="appbar-title">{title}</p>
            <p className="today">{todayLabel()}</p>
            <div className="who">
              <div className="who-text">
                <b>{person.fullName}</b>
                <span>{me.isOicToday ? 'OIC, Regional Director today' : roleLine}</span>
              </div>
              <div className="avatar" title={person.email} aria-label={`Signed in as ${person.email}`}>
                {initials}
              </div>
            </div>
          </header>
          {saving > 0 && (
            <div className="saving-pill" role="status">
              Saving… please wait
            </div>
          )}
          <main className="page-main">
            <div className="main-inner">
              <div className="page-head">
                <div>
                  <h1>{title}</h1>
                  {description && <p>{description}</p>}
                </div>
                {actions && <div className="actions">{actions}</div>}
              </div>
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
