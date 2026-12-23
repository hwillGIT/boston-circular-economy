/**
 * @fileoverview ErrorNotice.tsx
 *
 * What a visitor sees when a whole page fails: what happened, a button that helps, and a way
 * back to the start.
 */

import type { MappedFrontendError } from '../lib/errors/errorCatalog';
import '../decision/decision.css';
import '../pages/NotFound.css';

/** What the notice needs. */
interface ErrorNoticeProps {
  /** The error, already in plain words. */
  error: MappedFrontendError;
  /** Runs when the visitor wants to try again. */
  onRetry: () => void;
}

/**
 * Draws the notice.
 *
 * The link to the start is an ordinary link and loads the site again. A link from the router
 * would not work here, because the router may be the very thing that failed.
 */
export default function ErrorNotice({ error, onRetry }: ErrorNoticeProps) {
  const reload = error.nextStep === 'reload';
  return (
    <main className="not-found-page" role="alert" data-error-code={error.code}>
      <h1>Something went wrong</h1>
      <p>{error.message}</p>
      {error.requestId && <p>If you write to us about this, mention reference code {error.requestId}.</p>}
      <div className="decision-actions">
        {error.nextStep !== 'fix' && (
          <button
            className="decision-button"
            type="button"
            onClick={reload ? () => window.location.reload() : onRetry}
          >
            {reload ? 'Reload the page' : 'Try again'}
          </button>
        )}
        <a className="decision-button decision-button--secondary" href={import.meta.env.BASE_URL}>
          Start over
        </a>
      </div>
    </main>
  );
}
