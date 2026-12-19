/**
 * A titled list of result cards for one group of options. Each card shows the name of an option
 * with an optional type, summary and facts, and offers a button that opens the option.
 *
 * `selectedId` marks the picked card. `onHighlight` adds list and map sync: a click on the card and a
 * second button each pick an option without leaving the page.
 */

import './decision.css';

/** One fact line of a result card, shown as a list item. */
export interface ResultFact {
  /** Text of the list item. */
  label: string;
}

/** The data of one result card. The page builds it from its own option type. */
export interface DecisionResult {
  /**
   * Identifies the result. It is the React key, the `data-result-id` of the card, and the value that
   * `selectedId` is compared with. The comparison is strict, so `7` and `'7'` are different ids.
   */
  id: string | number;
  /** Title of the card, in the `h3`. The card always renders it. It is also the hidden text of each button. */
  name: string;
  /** Label above the title. It renders when truthy. */
  type?: string;
  /** Paragraph under the title. It renders when truthy. */
  summary?: string;
  /** List items under the summary, in array order. The list renders when the array has one item or more. */
  facts?: ResultFact[];
}

/** Props of {@link ResultCards}. */
export interface ResultCardsProps {
  /** The cards, rendered in array order. An empty array renders the heading and an empty list. */
  results: DecisionResult[];
  /** Text of the `h2` that names the section. Defaults to `Options`. */
  heading?: string;
  /**
   * The `id` of the `h2`, which the section names through `aria-labelledby`. Defaults to
   * `decision-results-heading`. Two lists on one page need two different values.
   */
  headingId?: string;
  /** Fires with the result when a visitor clicks the details button. */
  onSelect: (result: DecisionResult) => void;
  /** Visible text of the details button. Defaults to `View details`. */
  selectLabel?: string;
  /**
   * The `id` of the picked result. The card with an equal `id` gets the `is-selected` class and
   * `aria-current="true"`. An absent value marks no card.
   */
  selectedId?: string | number;
  /**
   * Switches on list and map sync. When present, a click on a card fires it with the result, and each
   * card gets a second button, `highlightLabel`, that fires it too. Both keep the visitor on the page.
   * When absent, the details button is the only action of a card.
   */
  onHighlight?: (result: DecisionResult) => void;
  /** Visible text of the pick button. It shows only with `onHighlight`. Defaults to `Show on map`. */
  highlightLabel?: string;
}

/**
 * Renders the section, the heading, and one card for each result.
 *
 * @remarks
 * The body runs in these steps:
 * 1. Fill each prop default.
 * 2. Render the `section` and the `h2` that names it.
 * 3. Render one `article` for each result, in array order.
 * 4. For each card, test `selectedId` against the result, which sets the class and `aria-current` of step 5.
 * 5. Set the attributes of the `article`, and attach the click handler when `onHighlight` exists.
 * 6. Render the type, title, summary and facts.
 * 7. Render the buttons: two with `onHighlight`, one without it.
 *
 * @example
 * // Inputs: results Alpha (id 'a', with facts), Beta (id 7) and Gamma (id 'c'), `selectedId` 7.
 * // With `onHighlight`, Beta renders as `result-card is-selected result-card--clickable` with
 * // `aria-current="true"`. Alpha and Gamma carry `result-card result-card--clickable`.
 * // A click on the Alpha card calls onHighlight(Alpha). The "Show on map" button of Alpha calls
 * // onHighlight(Alpha) and the "View details" button calls onSelect(Alpha). Each click
 * // stops at its button, so each button fires one callback.
 * // Without `onHighlight`, each card has one "View details" button and the card itself has no click handler.
 * <ResultCards
 *   heading="Free options"
 *   headingId="free-options-heading"
 *   results={[
 *     { id: 'a', name: 'Alpha Repair', type: 'Repair shop', summary: '1 Main St', facts: [{ label: 'Free' }] },
 *     { id: 7, name: 'Beta' },
 *     { id: 'c', name: 'Gamma' },
 *   ]}
 *   selectedId={7}
 *   onHighlight={(result) => setPicked(result.id)}
 *   onSelect={(result) => openOption(result.id)}
 * />
 */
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
  // Steps 2 and 3: the section names itself through the `h2` of step 2, and the `div` holds the
  // cards of step 3.
  return (
    <section aria-labelledby={headingId}>
      <h2 className="decision-section-heading" id={headingId}>
        {heading}
      </h2>
      <div className="result-list">
        {results.map((result) => {
          // Step 4: the one test that step 5 reads twice. Strict equality means a number never matches its string.
          const isSelected = selectedId !== undefined && result.id === selectedId;
          return (
            // Step 5: the card. The class adds `is-selected` for the picked card and `result-card--clickable`
            // when a click on the card fires `onHighlight`, which the `onClick` below attaches.
            <article
              className={`result-card${isSelected ? ' is-selected' : ''}${onHighlight ? ' result-card--clickable' : ''}`}
              data-result-id={result.id}
              // A page finds the card by `data-result-id` and calls `focus()` after a map marker pick.
              // The value -1 allows that script focus and keeps the card out of the Tab order.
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
                    // Step 7: the click stops at the button, so the card handler of step 5 does not fire a second time.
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
                // Without `onHighlight` the card has no click handler, so this button calls `onSelect` directly.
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
