import { useNavigate } from '@tanstack/react-router';
import { recycleCoverageRows, type RepairOption } from './optionAdapter';
import { updateJourneyState, useJourneyState } from './journeyState';

/**
 * Lists what the shown results offer for recycling, one row for each item the visitor chose.
 *
 * @param props - The component props.
 * @param props.options - The options on the results page, from `adaptRepairOptions`. A row counts the
 *   options with the `recycle` activity. An empty list gives a count of 0 in every row.
 * @remarks
 * The component runs these steps:
 *
 * 1. Read the journey from storage and the router `navigate` function.
 * 2. Build the rows with `recycleCoverageRows`. It gives one row for each item category and one for
 *    each item without a category.
 * 3. Count the options that carry the `recycle` activity as `totalRecycle`.
 * 4. Render the heading and two paragraphs. A `totalRecycle` of 0 selects the paragraphs that say
 *    no recycling place is confirmed. Any other value selects the paragraphs that say the listed
 *    places take items and the exact item needs a call.
 * 5. Render every row, including a row with a count of 0. A row shows its label and either the
 *    count of places or the sentence that no recycling provider is listed.
 * 6. When `totalRecycle` is 0, render two buttons. Each sets the goal to `repair` or `reuse` and
 *    opens `/results`. That page reads the same items and place from storage.
 *
 * The wording `not confirmed — call first` matches `acceptanceNoteForCategories`. A listing that
 * omits the exact item confirms nothing, so the text sends the visitor to call.
 *
 * Rendered states: no option with `recycle` gives the notes, zero rows, and two buttons. One or more
 * such options give the notes, counted rows, and no buttons.
 */
export function RecycleCoverage({ options }: { options: RepairOption[] }) {
  // Step 1: read the journey and the router `navigate` function.
  const journey = useJourneyState();
  const navigate = useNavigate();
  // Step 2: the rows feed the list of step 5.
  const rows = recycleCoverageRows(journey.items, options);
  // Step 3: the count selects the notes of step 4 and the buttons of step 6.
  const totalRecycle = options.filter((option) => option.activities.includes('recycle')).length;

  // Step 6: the handler behind the two buttons. It replaces only the goal and leaves the items and
  // the place as stored.
  const checkGoal = (goal: 'repair' | 'reuse') => {
    updateJourneyState({ goal });
    void navigate({ to: '/results' });
  };

  // Steps 4 to 6 render in page order.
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
