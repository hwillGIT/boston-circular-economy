/**
 * @fileoverview DecisionStates.tsx
 *
 * What a visitor sees when there is nothing to show: a friendly explanation, and a button that
 * leads somewhere useful.
 */

import type { ReactNode } from 'react';
import './decision.css';

/** What the message is made of. */
export interface DecisionEmptyStateProps {
  /** The short version, in big letters. */
  title: string;
  /** The explanation below it. */
  children: ReactNode;
  /** The words on the button. Without them there is no button. */
  actionLabel?: string;
  /** Runs when the button is pressed. */
  onAction?: () => void;
}

/** Draws the message. */
export function DecisionEmptyState({
  title,
  children,
  actionLabel,
  onAction,
}: DecisionEmptyStateProps) {
  return (
    <section className="decision-empty" role="status">
      <h2>{title}</h2>
      <div>{children}</div>
      {actionLabel && (
        <div className="decision-actions">
          <button className="decision-button" onClick={onAction} type="button">
            {actionLabel}
          </button>
        </div>
      )}
    </section>
  );
}
