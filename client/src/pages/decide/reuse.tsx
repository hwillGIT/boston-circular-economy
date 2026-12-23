/**
 * @fileoverview reuse.tsx
 *
 * The direct way into the questions for people who want to pass something on.
 */

import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  ItemsStep,
  parseDecisionSearchParams,
  updateJourneyState,
} from '../../decision';

/** Puts this page at `/decide/reuse`, and sets reuse as the goal before it opens. */
export const Route = createFileRoute('/decide/reuse')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    // The goal comes last, so it wins over whatever the address says.
    hydrateJourneyFromSearch(search);
    updateJourneyState({ goal: 'reuse' });
  },
  component: ReusePage,
});

/** Asks which items the visitor has. `ItemsStep` does the work. */
function ReusePage() {
  // The goal is set by now, so the step does not send anyone away.
  return (
    <ItemsStep
      routes={{
        self: '/decide/reuse',
        next: '/decision/recommendation',
        back: '/decide',
        guardGoalTo: '/decide',
        guardCarriesSearch: true,
      }}
      leadIn="You are starting the reuse path: this finds donation, resale, and lending options for an item that still works."
    />
  );
}
