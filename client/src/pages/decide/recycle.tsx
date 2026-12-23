/**
 * @fileoverview recycle.tsx
 *
 * The direct way into the questions for people who want to recycle something.
 */

import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  ItemsStep,
  parseDecisionSearchParams,
  updateJourneyState,
} from '../../decision';

/** Puts this page at `/decide/recycle`, and sets recycling as the goal before it opens. */
export const Route = createFileRoute('/decide/recycle')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    // The goal comes last, so it wins over whatever the address says.
    hydrateJourneyFromSearch(search);
    updateJourneyState({ goal: 'recycle' });
  },
  component: RecyclePage,
});

/** Asks which items the visitor has. `ItemsStep` does the work. */
function RecyclePage() {
  // The goal is set by now, so the step does not send anyone away.
  return (
    <ItemsStep
      routes={{
        self: '/decide/recycle',
        next: '/decision/recommendation',
        back: '/decide',
        guardGoalTo: '/decide',
        guardCarriesSearch: true,
      }}
      leadIn="You are starting the recycle path: this finds a responsible end-of-life option for an item that cannot be repaired or passed on. The preview data has no recycling drop-off yet, so the results page will say what is missing and offer the nearest next step."
    />
  );
}
