/**
 * @fileoverview ReuseCoverage.tsx
 *
 * Shows all eight ways to reuse something, and how many places offer each. Most people know
 * donating. Fewer think of lending or renting out.
 */

import { countOptionsByActivity, type RepairOption } from './optionAdapter';
import { REUSE_ACTIVITIES } from './resultRequestPlan';

/** Draws the list, including the ways that nobody nearby offers. */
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
