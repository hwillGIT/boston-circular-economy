/**
 * @fileoverview PageError.tsx
 *
 * Connects the error notice to the router. When one page fails, the bar at the top and the links
 * at the bottom stay, and only the page itself makes room for the notice.
 */

import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { mapBrowserErrorToCatalog } from '../lib/errors/explainError';
import ErrorNotice from './ErrorNotice';

/** Draws the notice for a page that failed. Trying again also loads the page's data again. */
export default function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  /** Forgets the error, and starts the page from the beginning. */
  const retry = () => {
    reset();
    void router.invalidate();
  };
  return <ErrorNotice error={mapBrowserErrorToCatalog(error)} onRetry={retry} />;
}
