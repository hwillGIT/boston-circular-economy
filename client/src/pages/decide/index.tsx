import { createFileRoute, Link } from '@tanstack/react-router';
import {
  GoalStep,
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
} from '../../decision';

/**
 * Route `/decide`, the entry page of the alias flow. It asks the goal question and offers a direct
 * link to each path below it.
 *
 * @remarks
 * The route runs in these steps:
 * 1. `validateSearch` parses the search object with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid values into the stored journey with `hydrateJourneyFromSearch`.
 *    The merge runs before the first render, so step 3 reads the goal that a shared link carries.
 * 3. `DecidePage` renders `GoalStep`, which stores the choice and opens `/decide/service-type`.
 * 4. `DecidePage` renders the link section below `GoalStep`.
 *
 * @example
 * // A run of the router with the memory history entry `/decide?goal=repair&priority=fast`:
 * // the stored journey is {"goal":"repair","items":[],"locationInput":""}.
 * // `priority=fast` is not a valid priority, so the merge ignores it.
 */
export const Route = createFileRoute('/decide/')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: DecidePage,
});

function DecidePage() {
  // Step 3: `GoalStep` replaces the URL of `/decide` on a goal choice. Continue opens
  // `/decide/service-type`.
  // Step 4: the link section follows `GoalStep`, below the goal choices and Continue. The goal
  // choices stay the main way in, and the links shortcut a visitor who already knows the path.
  // The page component holds no answers, because `GoalStep` owns the goal state.
  // The reuse, recycle, and repair links carry the goal only: `?goal=reuse`, `?goal=recycle`,
  // and `?goal=repair`. Each target then opens with its goal set from a fresh state. The repair
  // page sends a journey without a goal to `/decide`. The join link carries no search
  // parameters, because the join page reads no journey.
  return (
    <>
      <GoalStep routes={{ self: '/decide', next: '/decide/service-type' }} />
      <section className="decision-links" aria-labelledby="decide-links-heading">
        <div className="decision-links__inner">
          <h2 id="decide-links-heading">Or go straight to a path</h2>
          <p>
            Already know what you want to do with the item? Start that path directly — you can
            still answer the rest of the questions on the way.
          </p>
          <ul>
            <li>
              <Link
                className="decision-link-card"
                to="/decide/reuse"
                search={{ goal: 'reuse' }}
              >
                <strong>Reuse it</strong>
                <span>Find donation and resale options for an item that still works.</span>
              </Link>
            </li>
            <li>
              <Link
                className="decision-link-card"
                to="/decide/recycle"
                search={{ goal: 'recycle' }}
              >
                <strong>Recycle it</strong>
                <span>Find a responsible end-of-life option for an item that cannot be used.</span>
              </Link>
            </li>
            <li>
              <Link
                className="decision-link-card"
                to="/decide/repair"
                search={{ goal: 'repair' }}
              >
                <strong>Repair it</strong>
                <span>Answer what matters most and how far you will travel.</span>
              </Link>
            </li>
            <li>
              <Link className="decision-link-card" to="/decide/join">
                <strong>Take part</strong>
                <span>What taking part in the circular economy means, and how to start.</span>
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}
