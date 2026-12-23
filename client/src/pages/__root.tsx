/**
 * Defines the root route: the layout that every page shares, and the page for an address that
 * matches no route.
 */
import { createRootRoute, Link, Outlet, useRouterState } from '@tanstack/react-router';
import AppHeader from '../components/AppHeader';
import './NotFound.css';

/**
 * Registers the root route of the route tree.
 *
 * `component` is {@link RootLayout}, which wraps every child route. `notFoundComponent` is
 * {@link NotFoundPage}, which the router shows for an address that matches no route.
 */
export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});

/**
 * Renders the not-found page: a heading, a short explanation, and three links back into the tool.
 *
 * @remarks
 * The links go to the landing page (`/`), to the first step of the decision journey
 * (`/decision/goal`), and to the map (`/explore`).
 */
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
 * Renders the shell around the current page: the header, the page outlet, and the footer.
 *
 * @remarks
 * 1. The component reads the current `location.pathname` from the router state.
 * 2. The shell renders `AppHeader`, then `Outlet` for the matched page, then the footer.
 * 3. The footer links open `/track` and `/impact`. The feedback link opens `/feedback` with the search `{ kind: 'tool', page: pathname }`.
 *    The tool report form then receives the page the visitor came from.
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
