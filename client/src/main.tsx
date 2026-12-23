import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createRouter, createBrowserHistory } from '@tanstack/react-router';
import { followChoices, startVisit } from './personas/visit';
import { routeTree } from './routeTree.gen';
import './index.css';

/**
 * Starts the client: it rewrites a hash link, builds the router, and renders the app.
 *
 * @remarks
 * The module runs these steps in order:
 *
 * 1. Base path. `BASEPATH` is the path under which GitHub Pages serves the site, which matches the
 *    `base` option of `vite.config.ts`. Route paths in the app leave it out, and the router adds it.
 *    The build also writes `404.html`, so this module runs at every route path. See
 *    `pagesFallback` in `vite.config.ts`.
 * 2. Hash link. A shared link can carry a hash path such as `/#/search?zip=02131`. When the hash
 *    starts with `#/`, `replaceState` sets the URL to `BASEPATH` plus the hash without its `#`.
 *    The link then opens the page it names. The existing path and query are replaced.
 * 3. Router. `createRouter` takes the generated route tree, browser history, and `BASEPATH`.
 * 4. Types. The `Register` declaration gives `Link` and `useNavigate` the route paths of this router.
 * 5. Visit. `startVisit` counts this visit, before any page records what the visitor does.
 *    `followChoices` records each answer as the visitor gives it.
 * 6. Render. `RouterProvider` renders inside `StrictMode` into the element with the id `root`.
 *
 * | Start URL | URL after step 2 |
 * | --- | --- |
 * | `/boston-circular-economy/#/search?zip=02131&q=tv` | `/boston-circular-economy/search?zip=02131&q=tv` |
 * | `/boston-circular-economy/#/` | `/boston-circular-economy/` |
 * | `/boston-circular-economy/#explore-map` | unchanged, an anchor keeps its hash |
 * | `/boston-circular-economy/?a=1#/search` | `/boston-circular-economy/search` |
 * | `/#/search?q=1#frag` | `/boston-circular-economy/search?q=1#frag` |
 */
const BASEPATH = '/boston-circular-economy';

// Step 2: the rewrite runs before the router reads the URL.
if (typeof window !== 'undefined') {
  const hash = window.location.hash;
  if (hash.startsWith('#/')) {
    window.history.replaceState(null, '', BASEPATH + hash.slice(1));
  }
}

// Step 3: build the router from the generated route tree, browser history, and `BASEPATH`.
const router = createRouter({ routeTree, history: createBrowserHistory(), basepath: BASEPATH });

// Step 4: register the route paths of this router for `Link` and `useNavigate`.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Step 5: count this visit.
startVisit();
followChoices();

// Step 6: render `RouterProvider` inside `StrictMode` into the element with the id `root`.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
