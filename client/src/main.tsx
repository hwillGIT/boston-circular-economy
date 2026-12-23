/**
 * @fileoverview main.tsx
 *
 * This is where the site starts. It sets up the pages, begins counting the visit, and puts
 * everything on the screen.
 *
 * Old links with a `#` in them still work. They are rewritten here before anyone looks at them.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createRouter, createBrowserHistory } from '@tanstack/react-router';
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

/** The guide that knows which address belongs to which page. */
const router = createRouter({ routeTree, history: createBrowserHistory(), basepath: BASEPATH });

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
    <RouterProvider router={router} />
  </StrictMode>,
);
