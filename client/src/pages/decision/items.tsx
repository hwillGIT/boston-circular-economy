/**
 * @fileoverview items.tsx
 *
 * Step two of the questions: which items do you have?
 */

import { createFileRoute } from '@tanstack/react-router';
import {
  hydrateJourneyFromSearch,
  ItemsStep,
  parseDecisionSearchParams,
} from '../../decision';

/**
 * Puts this page at `/decision/items`. Answers in the address go onto the notepad before the
 * page opens.
 */
export const Route = createFileRoute('/decision/items')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: ItemsPage,
});

/** Shows the question. `ItemsStep` does the work. */
function ItemsPage() {
  // Someone without a goal goes back to the first question. That page reads the notepad itself,
  // so nothing has to travel along in the address.
  return (
    <ItemsStep
      routes={{
        self: '/decision/items',
        next: '/decision/recommendation',
        back: '/decision/goal',
        guardGoalTo: '/decision/goal',
        guardCarriesSearch: false,
      }}
    />
  );
}
