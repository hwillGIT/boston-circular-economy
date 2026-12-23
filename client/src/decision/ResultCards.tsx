/**
 * @fileoverview ResultCards.tsx
 *
 * A list of cards, one for each place that can help. On pages with a map, tapping a card also
 * shows the place there.
 */

import './decision.css';

/** One line of facts on a card. */
export interface ResultFact {
  /** What it says. */
  label: string;
}

/** What one card shows. */
export interface DecisionResult {
  /** The card's own name, used to mark the chosen one. */
  id: string | number;
  /** The name of the place. */
  name: string;
  /** The small line above it. */
  type?: string;
  /** A sentence below it. */
  summary?: string;
  /** The lines with cost, distance, hours, and items. */
  facts?: ResultFact[];
}

/** What the list needs. */
export interface ResultCardsProps {
  /** The cards, in the order they appear. */
  results: DecisionResult[];
  /** The title above them. */
  heading?: string;
  /**
   * The title's own name on the page. Two lists on one page need two different ones, so a
   * screen reader can tell them apart.
   */
  headingId?: string;
  /** Runs when the visitor wants to see more about a place. */
  onSelect: (result: DecisionResult) => void;
  /** The words on that button. */
  selectLabel?: string;
  /** Which card is the chosen one. */
  selectedId?: string | number;
  /** Runs when the visitor wants to see a place on the map. Pages without a map leave this out. */
  onHighlight?: (result: DecisionResult) => void;
  /** The words on the map button. */
  highlightLabel?: string;
}

/** Draws the list. */
export function ResultCards({
  results,
  heading = 'Options',
  headingId = 'decision-results-heading',
  onSelect,
  selectLabel = 'View details',
  selectedId,
  onHighlight,
  highlightLabel = 'Show on map',
}: ResultCardsProps) {
  // The section is named after its own title, so screen readers can list it.
  return (
    <section aria-labelledby={headingId}>
      <h2 className="decision-section-heading" id={headingId}>
        {heading}
      </h2>
      <div className="result-list">
        {results.map((result) => {
          // Whether this is the chosen card.
          const isSelected = selectedId !== undefined && result.id === selectedId;
          return (
            // On pages with a map, the whole card can be pressed.
            <article
              className={`result-card${isSelected ? ' is-selected' : ''}${onHighlight ? ' result-card--clickable' : ''}`}
              data-result-id={result.id}
              // `-1` lets the map move the keyboard to this card, without adding a stop for
              // people who use Tab.
              tabIndex={-1}
              aria-current={isSelected ? true : undefined}
              key={result.id}
              onClick={onHighlight ? () => onHighlight(result) : undefined}
            >
              <div>
                {result.type && <p className="result-card__type">{result.type}</p>}
                <h3 className="result-card__title">{result.name}</h3>
                {result.summary && <p className="result-card__summary">{result.summary}</p>}
                {result.facts && result.facts.length > 0 && (
                  <ul className="result-card__facts">
                    {result.facts.map((fact, index) => (
                      <li className="result-card__fact" key={`${result.id}-${index}`}>
                        {fact.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {onHighlight ? (
                <div className="result-card__actions">
                  <button
                    className="decision-button decision-button--secondary result-card__action"
                    // This press is for the button. The card underneath must not react as well.
                    onClick={(event) => {
                      event.stopPropagation();
                      onHighlight(result);
                    }}
                    type="button"
                  >
                    {highlightLabel}
                    <span className="visually-hidden">: {result.name}</span>
                  </button>
                  <button
                    className="decision-button decision-button--secondary result-card__action"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(result);
                    }}
                    type="button"
                  >
                    {selectLabel}
                    <span className="visually-hidden">: {result.name}</span>
                  </button>
                </div>
              ) : (
                // Without a map there is only this one button.
                <button
                  className="decision-button decision-button--secondary result-card__action"
                  onClick={() => onSelect(result)}
                  type="button"
                >
                  {selectLabel}
                  <span className="visually-hidden">: {result.name}</span>
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
