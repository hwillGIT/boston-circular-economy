/**
 * @fileoverview StickyActionBar.tsx
 *
 * Keeps the most important button at the bottom of the screen, within reach of a thumb, however
 * long the page is.
 */

import { useEffect, type ReactNode } from 'react';
import './StickyActionBar.css';

/** What the bar needs. */
export interface StickyActionBarProps {
  /** The button or link inside it. */
  children: ReactNode;
  /** What a screen reader calls the bar. */
  ariaLabel?: string;
  /** Why the button does not work yet. A gray button without a reason leaves people guessing. */
  disabledReason?: string;
}

/** Draws the bar. */
export function StickyActionBar({ children, ariaLabel, disabledReason }: StickyActionBarProps) {
  /**
   * Leaves room at the bottom of the page while the bar is there, so it never covers the last
   * line.
   */
  useEffect(() => {
    document.body.classList.add('has-sticky-action-bar');
    return () => {
      document.body.classList.remove('has-sticky-action-bar');
    };
  }, []);

  // The reason comes first, so people read it before they try the button.
  return (
    <div className="sticky-action-bar" role="region" aria-label={ariaLabel}>
      {disabledReason !== undefined && disabledReason !== '' && (
        <p className="sticky-action-bar__reason" role="status">
          {disabledReason}
        </p>
      )}
      <div className="sticky-action-bar__inner">{children}</div>
    </div>
  );
}
