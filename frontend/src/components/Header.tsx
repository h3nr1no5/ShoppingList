import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { useApiHealthContext } from '../context/useApiHealthContext';
import ThemeToggle from './ThemeToggle';
import LanguageToggle from './LanguageToggle';
import ProgressRing from './ProgressRing';

interface HeaderProgress {
  checked: number;
  total: number;
  label: string;
}

interface HeaderProps {
  progress?: HeaderProgress;
  /** When provided, renders a "show checked items" toggle in the navbar */
  showCheckedToggle?: {
    /** Currently checked state (persisted by the caller) */
    checked: boolean;
    /** Called when the user toggles the checkbox */
    onToggle: (checked: boolean) => void;
  };
  /** When provided, renders an "A-Z sort" toggle in the menu */
  sortAlphaToggle?: {
    checked: boolean;
    onToggle: (checked: boolean) => void;
  };
}

const Header: React.FC<HeaderProps> = ({ progress, showCheckedToggle, sortAlphaToggle }) => {
  const { t } = useTranslation();
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const { status } = useApiHealthContext();

  const handleLogout = (): void => {
    logout();
    setMenuOpen(false);
    navigate('/login');
  };

  const toggleMenu = (): void => {
    setMenuOpen((prev) => !prev);
  };

  const closeMenu = (): void => {
    setMenuOpen(false);
  };

  // Close menu on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        closeMenu();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  // Prevent body scroll when menu is open
  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  return (
    <header className="header">
      <div className="header-container">
        <div className="header-left">
          <Link to="/" className={`logo${status === 'disconnected' ? ' is-offline' : ''}`} onClick={closeMenu}>
            <span className="logo-icon" aria-hidden="true">🛒</span>
            {status === 'disconnected' && (
              <span className="offline-badge" aria-hidden="true">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M805-69 411-463q-54 13-99.5 42T232-357l-63-63q37-37 76.5-65t94.5-50L229-646q-47 23-89 54.5T63-526L0-589q36-37 77-69t84-55l-92-92 43-43 736 736-43 43Zm-325-58q-36 0-63-27t-27-63q0-36 27-63t63-27q36 0 63 27t27 63q0 36-27 63t-63 27Zm248-230q-33-32-60-51.5T599-447L486-560q95 2 167.5 39T791-420l-63 63Zm169-169q-88-84-192.5-134T480-710q-37 0-71 4.5T352-693l-73-73q44-16 95.5-25t105.5-9q140 0 263.5 58T960-589l-63 63Z"/></svg>
              </span>
            )}
          </Link>

          {progress && (
            <div className="header-progress">
              <ProgressRing
                checked={progress.checked}
                total={progress.total}
                label={progress.label}
                showLabel={true}
                showValue={false}
              />
            </div>
          )}

          {showCheckedToggle && (
            <label className="show-checked-toggle">
              <input
                type="checkbox"
                checked={showCheckedToggle.checked}
                onChange={(e) => showCheckedToggle.onToggle(e.target.checked)}
                aria-label={t('list.show_checked')}
              />
              <span>{t('list.show_checked')}</span>
            </label>
          )}
        </div>

        {/* Desktop nav — hidden on mobile via CSS */}
        <nav className="nav">
          {sortAlphaToggle && (
            <label className="show-checked-toggle">
              <input
                type="checkbox"
                checked={sortAlphaToggle.checked}
                onChange={(e) => sortAlphaToggle.onToggle(e.target.checked)}
                aria-label={t('list.sort_a_z')}
              />
              <span>{t('list.sort_a_z')}</span>
            </label>
          )}
          <LanguageToggle />
          <ThemeToggle />
          {isAuthenticated ? (
            <div className="user-menu">
              <span className="user-email">{user?.email}</span>
              <button onClick={handleLogout} className="btn btn-secondary">
                {t('nav.logout')}
              </button>
            </div>
          ) : (
            <div className="auth-links">
              <Link to="/login" className="btn btn-secondary">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="btn btn-primary">
                {t('nav.register')}
              </Link>
            </div>
          )}
        </nav>

        {/* Hamburger button — visible only on mobile */}
        <button
          className="hamburger-btn"
          onClick={toggleMenu}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? t('nav.close_menu') : t('nav.open_menu')}
          aria-controls="mobile-nav"
        >
          <span className="hamburger-icon" aria-hidden="true"></span>
        </button>
      </div>

      {/* Mobile Nav Overlay */}
      <div
        className={`nav-mobile-overlay ${menuOpen ? 'open' : ''}`}
        onClick={closeMenu}
        aria-hidden="true"
      />

      {/* Mobile Nav Panel */}
      <div
        id="mobile-nav"
        className={`nav-mobile-panel ${menuOpen ? 'open' : ''}`}
        ref={menuRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.navigation_menu')}
      >
        <div className="nav-mobile-header">
          <span className="nav-mobile-title">{t('nav.menu')}</span>
          <button
            className="nav-mobile-close"
            onClick={closeMenu}
            aria-label={t('nav.close_menu')}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M5 5L19 19M19 5L5 19"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <div className="nav-mobile-items">
          {sortAlphaToggle && (
            <label className="show-checked-toggle">
              <input
                type="checkbox"
                checked={sortAlphaToggle.checked}
                onChange={(e) => sortAlphaToggle.onToggle(e.target.checked)}
                aria-label={t('list.sort_a_z')}
              />
              <span>{t('list.sort_a_z')}</span>
            </label>
          )}
          <div className="mobile-toggle-row">
            <LanguageToggle />
            <ThemeToggle />
          </div>
          {isAuthenticated ? (
            <div className="user-menu">
              <span className="user-email">{user?.email}</span>
              <button onClick={handleLogout} className="btn btn-secondary">
                {t('nav.logout')}
              </button>
            </div>
          ) : (
            <div className="auth-links">
              <Link to="/login" className="btn btn-secondary" onClick={closeMenu}>
                {t('nav.login')}
              </Link>
              <Link to="/register" className="btn btn-primary" onClick={closeMenu}>
                {t('nav.register')}
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
