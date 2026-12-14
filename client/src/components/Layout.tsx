import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  FileLock2,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  MailCheck,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Button } from './ui';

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

const SIDEBAR_COLLAPSE_KEY = 'cipher_vault_sidebar_collapsed';

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-glow-ring">
            <div className="brand-icon">
              <ShieldCheck size={19} />
            </div>
          </div>
          <div className="brand-meta">
            <div className="brand-title">Cipher Vault</div>
            <div className="brand-subtitle">AES-256-GCM</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileOpen(false)}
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
                title={collapsed ? item.label : undefined}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span className="nav-label">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-badges">
            <span className="skill-badge">scrypt</span>
            <span className="skill-badge">CV1</span>
            <span className="skill-badge">CVF1</span>
          </div>
          <div className="desktop-collapse-wrap">
            <button
              type="button"
              className="collapse-toggle-btn"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
              {!collapsed && <span>Collapse Sidebar</span>}
            </button>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div className="topbar-title">{currentNav?.label ?? 'Cipher Vault'}</div>
          </div>

          <div className="topbar-right">
            <div
              className="security-mode-pill"
              title="Zero-Key-Storage Mode: Passphrases are used only in memory for scrypt key derivation and are never persisted on the server."
            >
              <span className="status-pulse-dot" aria-hidden="true" />
              <Lock size={12} aria-hidden="true" />
              <span>Zero-Key-Storage Mode</span>
            </div>

            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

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

            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut size={14} />
              <span>Logout</span>
            </Button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
