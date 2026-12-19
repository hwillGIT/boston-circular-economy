/**
 * Renders the reuse-ways section of a results page. It lists all eight reuse activities, so the
 * visitor sees each way that the page looked for and how many places offer it.
 */

import { countOptionsByActivity, type RepairOption } from './optionAdapter';
import { REUSE_ACTIVITIES } from './resultRequestPlan';

/**
 * Renders the reuse-ways list of a results page: the eight reuse activities of `REUSE_ACTIVITIES`,
 * each with the number of shown places that offer it.
 *
 * @param props.options - The options on the page. An option counts once under each reuse activity in
 *   its `activities`, even when the list repeats an activity. The counts cover these options only, so
 *   they follow whatever filter or cap the page applied before it passed them.
 *
 * @remarks
 * The body runs in these steps:
 * 1. `countOptionsByActivity` gives a `Map` from each of the eight activity names to its count. Every
 *    name starts at 0.
 * 2. Render the section `reuse-coverage`, labelled by the heading `Reuse ways`, with one intro sentence.
 * 3. Render one list item for each entry of `REUSE_ACTIVITIES`, in the order of that table, keyed by
 *    `activity`. The text starts with the `userWords` of the entry.
 *    A count of 0 continues with `no providers in the preview data`.
 *    Any other count continues with the count, `place` for 1 or `places` for more, and `in these results`.
 *
 * A way with no providers keeps its row, so the list shows every way the page looked for.
 *
 * @example
 * // A run of the server renderer with two options:
 * // activities ['donation_drop', 'donation_pick', 'donation_drop'] and
 * // ['donation_drop', 'resale_buy', 'repair_free'].
 * // <ReuseCoverage options={options} /> renders these rows:
 * // Drop off a donation — 2 places in these results
 * // Have a donation picked up — 1 place in these results
 * // Buy a used item — 1 place in these results
 * // Sell a used item — no providers in the preview data
 * // The rows for Borrow, Rent, Lend and Refill also read "no providers in the preview data".
 * // An empty `options` list renders all eight rows with that text.
 */
export function ReuseCoverage({ options }: { options: RepairOption[] }) {
  const counts = countOptionsByActivity(options);
  return (
    <section className="reuse-coverage" aria-labelledby="reuse-ways-heading">
      <h2 id="reuse-ways-heading">Reuse ways</h2>
      <p>
        What the preview data has for your item. A way with no providers is listed here, not hidden.
      </p>
      <ul>
        {REUSE_ACTIVITIES.map((entry) => {
          const count = counts.get(entry.activity) ?? 0;
          return (
            <li key={entry.activity}>
              {entry.userWords} —{' '}
              {count === 0
                ? 'no providers in the preview data'
                : `${count} ${count === 1 ? 'place' : 'places'} in these results`}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
