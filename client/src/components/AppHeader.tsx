/**
 * Site header: the logo link, the main navigation and the prototype notice.
 *
 * The left block links to `/`. The centre `nav` lists the links of `NAV_ITEMS`
 * and then the `children` of the header. The right block shows the notice
 * `No account needed` and the `PROTOTYPE` badge.
 */
import React from 'react';
import { Link, useMatchRoute } from '@tanstack/react-router';
import './AppHeader.css';

/** Props of {@link AppHeader}. */
interface AppHeaderProps {
  /** Extra navigation content, rendered inside the `nav` after the links. */
  children?: React.ReactNode;
}

/**
 * The navigation links, in display order. `icon` is a short text token drawn before the label
 * and hidden from assistive technology.
 */
const NAV_ITEMS = [
  { to: '/decision/goal', label: 'Find repair help', icon: 'START' },
  { to: '/explore', label: 'Explore', icon: 'MAP' },
] as const;

/**
 * Renders the header.
 *
 * @returns A `header` element with three blocks in this order: the logo link, the `nav` and the
 *   notice block.
 * @remarks A link receives the `active` class when the current route matches its `to` target or
 *   a route below it. A route under `/explore` keeps `Explore` active.
 */
const AppHeader: React.FC<AppHeaderProps> = ({ children }) => {
  const matchRoute = useMatchRoute();

  return (
    <header className="app-header">
      <div className="app-header-left">
        <Link to="/" className="app-header-logo-link">
          <div className="app-header-logo-container">
            <div className="app-header-logo-mark" aria-hidden="true">B</div>
            <div className="app-header-logo-text">
              <span className="app-header-city">CITY OF BOSTON</span>
              <span className="app-header-title">CIRCULAR ECONOMY TOOL</span>
            </div>
          </div>
        </Link>
      </div>

      {/* Each link tests the current route with `fuzzy: true`. A truthy match adds `active`. */}
      <nav className="app-header-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = matchRoute({ to: item.to, fuzzy: true });
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`app-header-nav-link ${isActive ? 'active' : ''}`}
            >
              <span className="app-header-nav-icon" aria-hidden="true">{item.icon}</span>
              <span className="app-header-nav-label">{item.label}</span>
            </Link>
          );
        })}
        {children}
      </nav>

      <div className="app-header-right">
        <span className="app-header-account-free">No account needed</span>
        <span className="app-header-prototype-badge">PROTOTYPE</span>
      </div>
    </header>
  );
};

export default AppHeader;
