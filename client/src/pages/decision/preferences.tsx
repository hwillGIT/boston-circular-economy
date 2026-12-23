/**
 * @fileoverview preferences.tsx
 *
 * Step four of the questions: what matters most to you?
 */

import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
  PreferencesStep,
} from '../../decision';

/**
 * Puts this page at `/decision/preferences`. Answers in the address go onto the notepad before
 * the page opens.
 */
export const Route = createFileRoute('/decision/preferences')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: PreferencesPage,
});

/** Shows the question. `PreferencesStep` does the work. */
function PreferencesPage() {
  return (
    <PreferencesStep
      routes={{
        self: '/decision/preferences',
        next: '/decision/travel',
        back: '/decision/recommendation',
        guardGoalTo: '/decision/goal',
        guardItemsTo: '/decision/items',
      }}
    />
  );
}
