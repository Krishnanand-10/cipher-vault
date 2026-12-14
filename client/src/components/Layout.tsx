import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  FileLock2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Menu,
  ShieldCheck,
  Table2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/text', label: 'Text Cryptification', icon: KeyRound },
  { to: '/files', label: 'File Vault', icon: FileLock2 },
  { to: '/mail', label: 'Encrypted Mail', icon: MailCheck },
  { to: '/rdbms', label: 'RDBMS to Excel', icon: Table2 },
  { to: '/reports', label: 'Reports & Audit', icon: BarChart3 },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const currentNav = NAV_ITEMS.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  const initials = (user?.displayName || user?.email || 'U')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-glow-ring">
            <div className="brand-icon">
              <ShieldCheck size={19} />
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="brand-title">Cipher Vault</div>
            <div className="brand-subtitle">AES-256-GCM</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="status-badge">
            <span className="status-pulse-dot" aria-hidden="true" />
            <span>Zero-Key-Storage</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <span className="skill-badge">scrypt</span>
            <span className="skill-badge">CV1</span>
            <span className="skill-badge">CVF1</span>
          </div>
          <div className="field-hint" style={{ fontSize: 11, lineHeight: 1.45 }}>
            Passphrases are never persisted. Verify artifacts using key fingerprints.
          </div>
        </div>
      </aside>

      <div className="main-column">
        <div className="topbar-wrap">
          <header className="topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu size={18} />
              </button>
              <div className="topbar-title">{currentNav?.label ?? 'Cipher Vault'}</div>
            </div>

            <div className="topbar-user">
              {user && (
                <div className="user-pill">
                  <div className="user-avatar" aria-hidden="true">
                    {initials}
                  </div>
                  <div className="user-meta">
                    <span className="user-name">{user.displayName}</span>
                    <span className="user-email">{user.email}</span>
                  </div>
                </div>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
                <LogOut size={14} />
                <span>Logout</span>
              </button>
            </div>
          </header>
        </div>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
