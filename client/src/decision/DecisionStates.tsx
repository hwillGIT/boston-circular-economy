/**
 * The centered message panel of the decision flow. It shows a heading and a body when a page has
 * nothing to display, and it offers one optional action button.
 *
 * `decision.css` styles `.decision-empty` as a bordered panel on the secondary background with
 * centered text. The `status` role marks the panel as a live status region.
 */

import type { ReactNode } from 'react';
import './decision.css';

/** Props of {@link DecisionEmptyState}. */
export interface DecisionEmptyStateProps {
  /** Heading of the panel. It renders as an `h2`. */
  title: string;
  /** Body of the panel. It renders in a `div` below the heading, so the caller supplies its own paragraphs. */
  children: ReactNode;
  /**
   * Text of the action button. The button renders when the label is a non-empty string.
   * An absent or empty label renders no button.
   */
  actionLabel?: string;
  /**
   * Click handler of the action button. A label without a handler renders a button whose click
   * does nothing.
   */
  onAction?: () => void;
}

/**
 * Renders a message panel with a heading, a body, and an optional action button.
 *
 * @remarks
 * The body runs in these steps:
 * 1. Render the `section` with the `status` role.
 * 2. Render `title` as the `h2`, the first child of the section.
 * 3. Render `children` in a `div` after the heading.
 * 4. Render the action `div` and its `button` when `actionLabel` is truthy. An empty string is falsy. The button has type
 *    `button` and takes `onAction` as its click handler.
 *
 * @example
 * // Values of the invalid option link panel in `pages/options/$optionId.tsx`.
 * <DecisionEmptyState
 *   title="Option details are unavailable"
 *   actionLabel="Return to results"
 *   onAction={() => void navigate({ to: '/results' })}
 * >
 *   <p>This option link is not valid.</p>
 * </DecisionEmptyState>
 * // Renders:
 * // <section class="decision-empty" role="status"><h2>Option details are unavailable</h2>
 * // <div><p>This option link is not valid.</p></div><div class="decision-actions">
 * // <button class="decision-button" type="button">Return to results</button></div></section>
 * // A click on the button calls `onAction` once.
 */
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
