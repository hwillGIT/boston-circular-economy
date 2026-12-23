/**
 * @fileoverview main.tsx
 *
 * This is where the site starts. It sets up the pages, begins counting the visit, stretches a
 * safety net for errors, and puts everything on the screen.
 *
 * Old links with a `#` in them still work. They are rewritten here before anyone looks at them.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createRouter, createBrowserHistory } from '@tanstack/react-router';
import FrontendErrorBoundary from './components/FrontendErrorBoundary';
import PageError from './components/PageError';
import { mapBrowserErrorToCatalog } from './lib/errors/explainError';
import { GlobalErrorInterceptor, reportToConsole } from './lib/errors/GlobalErrorInterceptor';
import { followChoices, startVisit } from './personas/visit';
import { routeTree } from './routeTree.gen';
import './index.css';

/** The folder our site lives in on GitHub Pages. Every address starts with it. */
const BASEPATH = '/boston-circular-economy';

// Turn an old address such as `/#/explore` into `/explore`, before the router sees it.
if (typeof window !== 'undefined') {
  const hash = window.location.hash;
  if (hash.startsWith('#/')) {
    window.history.replaceState(null, '', BASEPATH + hash.slice(1));
  }
}

// Listen from the first moment, so an error during the start is caught as well.
new GlobalErrorInterceptor().install();

/**
 * The guide that knows which address belongs to which page. When a page fails, it shows our
 * notice in its place and writes the error down.
 */
const router = createRouter({
  routeTree,
  history: createBrowserHistory(),
  basepath: BASEPATH,
  defaultErrorComponent: PageError,
  defaultOnCatch: (error) => reportToConsole(mapBrowserErrorToCatalog(error)),
});

/**
 * Teaches TypeScript our own pages, so a link to a page that does not exist is caught while we
 * write it.
 */
declare module '@tanstack/react-router' {
  /** The slot where the router library looks for our pages. */
  interface Register {
    router: typeof router;
  }
}

// Count this visit, and listen for the visitor's answers.
startVisit();
followChoices();

// Put the site on the screen. `StrictMode` helps us find mistakes while developing, and does
// nothing on the real site.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FrontendErrorBoundary>
      <RouterProvider router={router} />
    </FrontendErrorBoundary>
  </StrictMode>,
);
