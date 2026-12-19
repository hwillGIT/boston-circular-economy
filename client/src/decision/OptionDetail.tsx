/**
 * Renders the detail page of one option, such as a repair provider. A hero block names the option,
 * and a two-column grid places the page content beside a panel of labeled facts.
 *
 * `decision.css` caps `.option-detail` at 860 pixels. The grid has two columns: the content at 1fr
 * and the facts panel at 0.52fr with a 220 pixel minimum. Below 641 pixels the grid has one column.
 */

import type { ReactNode } from 'react';
import './decision.css';

/** Describes one labeled row of the facts panel of {@link OptionDetail}. */
export interface OptionDetailFact {
  /** Names the fact in bold. It renders in a block `strong`, above the value. */
  label: string;
  /** Holds the fact. It renders as the sibling after the label inside one `li`. */
  value: ReactNode;
}

export interface OptionDetailProps {
  /** Titles the option. It renders as the `h1` of the page and always renders. */
  name: string;
  /** Sets the kicker above the title, in small uppercase text. It renders when truthy. */
  type?: string;
  /** Sets the address line under the title. It renders when truthy. */
  address?: string;
  /** Sets the intro paragraph under the address, in large body text. It renders when truthy. */
  summary?: string;
  /**
   * Lists the rows of the facts panel, in array order. The panel renders when the array has one
   * row or more.
   * Defaults to an empty array, so the grid then holds the content column alone.
   */
  facts?: OptionDetailFact[];
  /** Page content. It renders in the left column of the grid, in `.detail-content`. */
  children?: ReactNode;
  /**
   * Labels the hero button, the last element of the hero. The button renders when the label is a
   * non-empty string.
   */
  actionLabel?: string;
  /** Handles a hero button click. A label without a handler renders a button whose click does nothing. */
  onAction?: () => void;
}

/**
 * Renders the hero, the content column, and the facts panel of one option.
 *
 * @remarks
 * The body runs in these steps:
 * 1. Default `facts` to an empty array.
 * 2. Render the hero in this order: `type`, `name`, `address`, `summary`, then the action button.
 *    Each optional element renders when its prop is truthy, so an empty string renders nothing.
 * 3. Render `children` in the content column of the grid.
 * 4. Render the facts panel after the content column when step 1 left one row or more. Each row
 *    becomes an `li` that holds the label and the value.
 *
 * The key of a fact row is its label joined to its array index. Two rows with the same label keep
 * distinct keys.
 *
 * @example
 * // Values in the shape that `pages/options/$optionId.tsx` passes. The data is fictional.
 * <OptionDetail
 *   name="Repair Cafe"
 *   type="Repair · Free"
 *   address="1 Main St"
 *   summary="Small appliances"
 *   facts={[{ label: 'Cost', value: 'Free' }, { label: 'Cost', value: 'Paid' }]}
 * >
 *   <p>child</p>
 * </OptionDetail>
 * // Renders:
 * // <article class="option-detail"><header class="option-detail__hero">
 * // <p class="decision-kicker">Repair · Free</p><h1 class="option-detail__title">Repair Cafe</h1>
 * // <p class="option-detail__address">1 Main St</p><p class="decision-intro">Small appliances</p>
 * // </header><div class="option-detail__grid"><div class="detail-content"><p>child</p></div>
 * // <aside class="option-detail__panel" aria-label="Location details"><h2>Before you go</h2>
 * // <ul class="option-detail__facts"><li><strong>Cost</strong>Free</li>
 * // <li><strong>Cost</strong>Paid</li></ul></aside></div></article>
 * // With only `name`, the hero holds the `h1` and the grid holds the empty content column.
 */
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
