/*
 * The GAS app's sidebar: the DHSUD seal and app name over a red rule, the menu, and Sign out at the
 * foot. The same sidebar is the pop-out drawer on phones (onClose shows its X button).
 */
import { LogOut, X } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { APP_FULL_NAME, APP_NAME } from '@leave/shared';
import seal from '../../assets/seal.png';
import type { MenuItem } from './menu';

interface SidebarProps {
  items: MenuItem[];
  current: MenuItem | undefined;
  onSignOut: () => void;
  signingOut: boolean;
  open?: boolean;
  onClose?: () => void;
}

function Brand() {
  return (
    <div className="side-brand">
      <img src={seal} alt="DHSUD seal" />
      <span>
        {APP_NAME}
        <small>{APP_FULL_NAME}</small>
      </span>
    </div>
  );
}

export function Sidebar({ items, current, onSignOut, signingOut, open, onClose }: SidebarProps) {
  // Headings only help when there is more than one group (staff see just their own pages).
  const grouped = new Set(items.map((item) => item.group)).size > 1;
  return (
    <aside className={open ? 'sidebar open' : 'sidebar'}>
      {onClose ? (
        <div className="drawer-head">
          <Brand />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close navigation">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <Brand />
      )}
      <div className="brand-rule" aria-hidden="true" />
      <nav aria-label="Main menu" className="side-nav">
        {items.map((item, index) => {
          const active = item === current;
          const Icon = item.icon;
          const heading = grouped && item.group !== items[index - 1]?.group ? item.group : null;
          return (
            <Fragment key={item.to}>
              {heading && <p className="nav-group">{heading}</p>}
              <Link
                to={item.to}
                onClick={onClose}
                className={active ? 'nav-item nav-active' : 'nav-item'}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="nav-label">{item.label}</span>
                {item.count ? <span className="badge">{item.count}</span> : null}
              </Link>
            </Fragment>
          );
        })}
      </nav>
      <div className="side-foot">
        <button type="button" className="nav-item small" onClick={onSignOut} disabled={signingOut}>
          <LogOut size={16} aria-hidden="true" />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </aside>
  );
}
