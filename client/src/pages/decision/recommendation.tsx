import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import {
  DecisionLayout,
  goalPresentation,
  goalRecommendation,
  hydrateJourneyFromSearch,
  parseDecisionSearchParams,
  searchParamsFromJourney,
  useJourneyState,
} from '../../decision';
import { DECISION_STEPS } from '../../decision/steps';

/**
 * Serves route `/decision/recommendation`, step 3 of the five-step decision flow. It shows the text
 * for the chosen goal and opens `/decision/preferences`.
 *
 * @remarks
 * The route runs in these steps:
 * 1. `validateSearch` parses the URL search object with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid values into the stored journey with `hydrateJourneyFromSearch`.
 *    The merge runs before the first render, so the page reads the goal and items that a shared
 *    link carries.
 * 3. `RecommendationPage` reads the journey and redirects an incomplete one, as its comments show.
 * 4. The page renders the title, the introduction, and the next step from `goalRecommendation`.
 *    `goalPresentation` names the option type on the primary button.
 * 5. The primary button opens `/decision/preferences`, and Change my goal opens `/decision/goal`.
 *    Back opens `/decision/items`. Each navigation carries the journey as search parameters.
 */
export const Route = createFileRoute('/decision/recommendation')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: RecommendationPage,
});

function RecommendationPage() {
  const navigate = useNavigate();
  const journey = useJourneyState();

  // Step 3: a journey without a goal redirects to `/decision/goal`. A journey with a goal and no
  // items redirects to `/decision/items`. Both use `replace`. The effect runs again
  // when the goal or the item count changes.
  useEffect(() => {
    if (!journey.goal)
      void navigate({ to: '/decision/goal', search: searchParamsFromJourney(journey), replace: true });
    else if (journey.items.length === 0)
      void navigate({ to: '/decision/items', search: searchParamsFromJourney(journey), replace: true });
  }, [journey.goal, journey.items.length, navigate]);

  // Step 4: `itemNames` lists the item types, which the introduction joins with `and`. The
  // introduction reads `your item` when no type is set. `goalRecommendation` and
  // `goalPresentation` read a missing goal as the repair goal.
  const itemNames = journey.items.map((item) => item.type).filter(Boolean);
  const presentation = goalPresentation(journey.goal);
  const recommendation = goalRecommendation(journey.goal);

  // Steps 4 and 5: `currentStep` 3 is the third entry of `DECISION_STEPS`, which is
  // `recommendation`. The alternatives list is fixed text for every goal.
  return (
    <DecisionLayout
      currentStep={3}
      steps={DECISION_STEPS}
      onBack={() =>
        void navigate({ to: '/decision/items', search: searchParamsFromJourney(journey) })
      }
    >
      <p className="decision-kicker">Your recommendation</p>
      <h1 className="decision-title">{recommendation.title}</h1>
      <p className="decision-intro">
        For {itemNames.join(' and ') || 'your item'}, {recommendation.intro}
      </p>
      <section className="recommendation-primary">
        <h2>Recommended next step</h2>
        <p>{recommendation.nextStep}</p>
      </section>
      <section className="recommendation-alternatives" aria-labelledby="alternatives-heading">
        <h2 id="alternatives-heading">Other choices remain available</h2>
        <ul>
          <li>
            <strong>Reuse or donate:</strong> appropriate when the item still works and someone else
            can use it.
          </li>
          <li>
            <strong>Other circular choices:</strong> resale, sharing, or parts recovery may keep
            value in use.
          </li>
          <li>
            <strong>Recycle:</strong> use a responsible electronics or material recycler when repair
            and reuse are not practical.
          </li>
        </ul>
      </section>
      <div className="decision-actions">
        <button
          className="decision-button"
          type="button"
          onClick={() =>
            void navigate({ to: '/decision/preferences', search: searchParamsFromJourney(journey) })
          }
        >
          Find {presentation.optionNoun} options
        </button>
        <button
          className="decision-text-button"
          type="button"
          onClick={() =>
            void navigate({ to: '/decision/goal', search: searchParamsFromJourney(journey) })
          }
        >
          Change my goal
        </button>
      </div>
    </DecisionLayout>
  );
}
