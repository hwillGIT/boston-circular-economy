/**
 * @fileoverview index.tsx
 *
 * The shorter way through the questions, with links for people who already know what they want.
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import {
  GoalStep,
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
} from '../../decision';

/**
 * Puts this page at `/decide`. Answers in the address go onto the notepad before the page
 * opens.
 */
export const Route = createFileRoute('/decide/')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: DecidePage,
});

/** Asks for the goal, and offers a direct link to each path below it. */
function DecidePage() {
  // The question comes first, because it helps everyone. The links below it save time for
  // people who already know the way. Each link sets the goal in the address, and nothing else.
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
