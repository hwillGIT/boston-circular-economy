/**
 * @fileoverview RecycleCoverage.tsx
 *
 * Tells a visitor, item by item, how many of the places on the page recycle it.
 */

import { useNavigate } from '@tanstack/react-router';
import { recycleCoverageRows, type RepairOption } from './optionAdapter';
import { updateJourneyState, useJourneyState } from './journeyState';

/**
 * Draws that list. When nobody recycles an item, it offers to look for a repair or a new owner
 * instead.
 */
export function RecycleCoverage({ options }: { options: RepairOption[] }) {
  // The items come from the notepad.
  const journey = useJourneyState();
  const navigate = useNavigate();
  // One line for each item.
  const rows = recycleCoverageRows(journey.items, options);
  /** How many places on the page recycle anything at all. */
  const totalRecycle = options.filter((option) => option.activities.includes('recycle')).length;

  /**
   * Switches to another goal and shows the results for it. The items and the place stay as they
   * are, so the visitor starts nothing over.
   */
  const checkGoal = (goal: 'repair' | 'reuse') => {
    updateJourneyState({ goal });
    void navigate({ to: '/results' });
  };

  // The list first, and other ideas below it when nobody recycles the item.
  return (
    <section className="recycle-coverage" aria-labelledby="recycle-coverage-heading">
      <h2 id="recycle-coverage-heading">Recycling in the preview data</h2>
      {totalRecycle === 0 ? (
        <>
          <p>
            What is accepted: nothing is confirmed. The preview data lists no recycling
            drop-off for any item, so no place here is confirmed to take your item for
            recycling.
          </p>
          <p>
            What is not accepted: the data does not say. No recycling provider is listed, so
            no item is confirmed accepted or refused — not confirmed, call first before you
            take an item anywhere for recycling.
          </p>
        </>
      ) : (
        <>
          <p>
            What is accepted: the places below take items for recycling. Each card says which
            items it is listed for.
          </p>
          <p>
            What is not accepted: the listing does not confirm your exact item. Contact the
            place to confirm before you travel — not confirmed, call first.
          </p>
        </>
      )}
      <ul>
        {rows.map((row) => (
          <li key={row.label}>
            {row.label} —{' '}
            {row.count === 0
              ? 'no recycling providers in the preview data'
              : `${row.count} ${row.count === 1 ? 'place' : 'places'} in these results`}
          </li>
        ))}
      </ul>
      {totalRecycle === 0 && (
        <div className="decision-actions">
          <button className="decision-button" type="button" onClick={() => checkGoal('repair')}>
            Check repair options
          </button>
          <button
            className="decision-button decision-button--secondary"
            type="button"
            onClick={() => checkGoal('reuse')}
          >
            Check reuse options
          </button>
        </div>
      )}
    </section>
  );
}
