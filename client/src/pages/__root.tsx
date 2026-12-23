/**
 * @fileoverview __root.tsx
 *
 * The outer shell that every page sits in: the bar at the top, the page in the middle, and the
 * links at the bottom.
 */

import { createRootRoute, Link, Outlet, useRouterState } from '@tanstack/react-router';
import AppHeader from '../components/AppHeader';
import './NotFound.css';

/**
 * Tells the router to put this shell around everything, and what to show when an address leads
 * nowhere.
 */
export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});

/** The "we cannot find this page" page, with a few good places to go instead. */
function NotFoundPage() {
  return (
    <main className="not-found-page">
      <h1>We could not find that page.</h1>
      <p>
        This address does not match a page in the tool. The link may be mistyped, or the page may
        have moved.
      </p>
      <ul className="not-found-page__links">
        <li>
          <Link to="/">Start over</Link>
        </li>
        <li>
          <Link to="/decision/goal">Find repair help</Link>
        </li>
        <li>
          <Link to="/explore">Browse the map</Link>
        </li>
      </ul>
    </main>
  );
}

/**
 * Draws the shell. The feedback link carries the current address along, so we know which page
 * someone is writing about.
 */
function RootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
      <div className="app-shell">
        <AppHeader />
        <Outlet />
        <footer className="app-footer">
          <div>
            <strong>City of Boston · Zero Waste Boston</strong>
            <span>Repair and reuse decision tool</span>
          </div>
          <span>
            Prototype listings are for planning. Contact a provider before making a trip.
            Place data ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>
            .
          </span>
          <nav className="app-footer__links" aria-label="More">
            <Link to="/track">Check a repair request</Link>
            <Link to="/impact">Our impact</Link>
            <Link to="/feedback" search={{ kind: 'tool', page: pathname }}>
              Give feedback
            </Link>
          </nav>
        </footer>
      </div>
  );
}
