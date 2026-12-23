/**
 * @fileoverview OptionDetail.tsx
 *
 * The layout of one place's own page: its name at the top, the story on the left, and the facts
 * on the right.
 */

import type { ReactNode } from 'react';
import './decision.css';

/** One line in the panel of facts. */
export interface OptionDetailFact {
  /** What it is about, such as "Hours". */
  label: string;
  /** The answer. */
  value: ReactNode;
}

/** What goes onto the page. Anything left out simply does not appear. */
export interface OptionDetailProps {
  /** The name of the place. */
  name: string;
  /** The small line above it, such as "Community provider". */
  type?: string;
  /** Where it is. */
  address?: string;
  /** A short introduction. */
  summary?: string;
  /** The lines in the panel, in the order they appear. */
  facts?: OptionDetailFact[];
  /** Everything else on the page. */
  children?: ReactNode;
  /** The words on the main button. Without them there is no button. */
  actionLabel?: string;
  /** Runs when that button is pressed. */
  onAction?: () => void;
}

/** Draws the page. */
export function OptionDetail({
  name,
  type,
  address,
  summary,
  facts = [],
  children,
  actionLabel,
  onAction,
}: OptionDetailProps) {
  return (
    <article className="option-detail">
      <header className="option-detail__hero">
        {type && <p className="decision-kicker">{type}</p>}
        <h1 className="option-detail__title">{name}</h1>
        {address && <p className="option-detail__address">{address}</p>}
        {summary && <p className="decision-intro">{summary}</p>}
        {actionLabel && (
          <button className="decision-button" onClick={onAction} type="button">
            {actionLabel}
          </button>
        )}
      </header>
      <div className="option-detail__grid">
        <div className="detail-content">{children}</div>
        {facts.length > 0 && (
          <aside className="option-detail__panel" aria-label="Location details">
            <h2>Before you go</h2>
            <ul className="option-detail__facts">
              {facts.map((fact, index) => (
                <li key={`${fact.label}-${index}`}>
                  <strong>{fact.label}</strong>
                  {fact.value}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </article>
  );
}
