import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  ChoiceCards,
  DecisionLayout,
  StickyActionBar,
  hydrateJourneyFromSearch,
  isItemCategory,
  isValidLocationInput,
  itemCategory,
  parseDecisionSearchParams,
  searchParamsFromJourney,
  updateJourneyState,
  useJourneyState,
  type TravelMode,
} from '../../decision';
import { DECISION_STEPS } from '../../decision/steps';

/**
 * Serves route `/decision/travel`, step 5 of the five-step decision flow. It collects the travel
 * mode, the location, and the willing distance, and then opens the search results.
 *
 * @remarks
 * The route runs in these steps:
 * 1. `validateSearch` parses the URL search object with `parseDecisionSearchParams`.
 * 2. `beforeLoad` merges the valid values into the stored journey with `hydrateJourneyFromSearch`.
 *    The merge runs before the first render, so the form starts from the answers that a shared link
 *    carries.
 * 3. `TravelPage` creates its form state from the stored journey and redirects an incomplete
 *    journey.
 * 4. Each answer change updates the form state, the stored journey, and the URL.
 * 5. Show my options validates the three answers and stores them. It then navigates to `/search`
 *    or to `/results`.
 */
export const Route = createFileRoute('/decision/travel')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    hydrateJourneyFromSearch(search);
  },
  component: TravelPage,
});

// The four travel mode cards, in display order. Each `id` is a `TravelMode` value, which the
// journey stores.
const TRAVEL_MODES = [
  { id: 'walk', label: 'Walk', description: 'I prefer options reachable on foot.' },
  { id: 'transit', label: 'Public transit', description: 'I can use the MBTA.' },
  { id: 'bike', label: 'Bike', description: 'I can travel by bicycle.' },
  { id: 'drive', label: 'Drive', description: 'I can travel by car.' },
];

function TravelPage() {
  const navigate = useNavigate();
  // Step 3: the form state starts from the stored journey, which step 2 hydrated before this
  // render. `showError` starts false and turns true on a failed submit in step 5.
  const journey = useJourneyState();
  const [travelMode, setTravelMode] = useState<TravelMode | undefined>(journey.travelMode);
  const [locationInput, setLocationInput] = useState(journey.locationInput);
  const [willingDistance, setWillingDistance] = useState<number | undefined>(
    journey.willingDistance,
  );
  const [showError, setShowError] = useState(false);

  // Step 3: a journey without a goal redirects to `/decision/goal`. Then a journey without items
  // redirects to `/decision/items`, and a journey without a priority redirects to
  // `/decision/preferences`. Each redirect carries the journey as search parameters and uses
  // `replace`.
  useEffect(() => {
    if (!journey.goal)
      void navigate({ to: '/decision/goal', search: searchParamsFromJourney(journey), replace: true });
    else if (journey.items.length === 0)
      void navigate({ to: '/decision/items', search: searchParamsFromJourney(journey), replace: true });
    else if (!journey.priority)
      void navigate({
        to: '/decision/preferences',
        search: searchParamsFromJourney(journey),
        replace: true,
      });
  }, [journey.goal, journey.items.length, journey.priority, navigate]);

  // Step 4: `syncTravel` stores one changed answer with `updateJourneyState` and writes the stored
  // journey to the URL. The `replace` navigation keeps one history entry for the whole page, so
  // Back returns to the previous decision step.
  const syncTravel = (patch: {
    travelMode?: TravelMode;
    locationInput?: string;
    willingDistance?: number;
  }) => {
    const next = updateJourneyState(patch);
    void navigate({
      to: '/decision/travel',
      search: searchParamsFromJourney(next),
      replace: true,
    });
  };

  // Step 5: `continueJourney` runs on Show my options. `locationIsValid` also drives the error list
  // and the `aria-invalid` flag of the location field in the render.
  const locationIsValid = isValidLocationInput(locationInput);
  const continueJourney = () => {
    // A missing answer shows the error summary, and the function stops before it stores anything.
    if (!travelMode || !locationIsValid || !willingDistance) {
      setShowError(true);
      return;
    }
    const zipcode = locationInput.trim();
    updateJourneyState({ travelMode, locationInput: zipcode, willingDistance });
    // `/search` takes a five-digit ZIP and a service type of `repair`, `reuse`, or `donate`.
    // A ZIP in any goal other than `recycle` goes to `/search`. A city name, and the `recycle`
    // goal, which has no service type, go to `/results`.
    if (journey.goal !== 'recycle' && /^\d{5}$/.test(zipcode)) {
      // The `repair` goal gives `repair`. The `reuse` and `circular` goals give `reuse`.
      const serviceType = journey.goal === 'repair' ? 'repair' : 'reuse';
      // The category is the first item type that maps to a valid category. `/search` receives
      // `category` only when an item type maps to one.
      const category = journey.items
        .map((item) => itemCategory(item.type))
        .find((value): value is string => value !== null && isItemCategory(value));
      void navigate({
        to: '/search',
        search:
          category === undefined
            ? { zipcode, radius: willingDistance, 'service-type': serviceType }
            : { zipcode, radius: willingDistance, category, 'service-type': serviceType },
      });
      return;
    }
    void navigate({ to: '/results' });
  };

  // Render: `currentStep` 5 is the fifth entry of `DECISION_STEPS`, which is `travel`. The error
  // summary lists each missing answer after a failed submit. The distance options are 1, 3, 5, 10,
  // and 20 miles, and the select stores the chosen value as a number.
  return (
    <DecisionLayout
      currentStep={5}
      steps={DECISION_STEPS}
      mainClassName="decision-main--has-bar"
      onBack={() =>
        void navigate({ to: '/decision/preferences', search: searchParamsFromJourney(journey) })
      }
    >
      <p className="decision-kicker">Travel preferences</p>
      <h1 className="decision-title">How far can you travel?</h1>
      <p className="decision-intro">
        These answers help present practical options. This preview does not calculate exact
        distance, so it will say when distance is unknown.
      </p>
      {showError && (
        <div className="decision-error-summary" role="alert">
          <strong>Check the fields below.</strong>
          <ul>
            {!travelMode && <li>Choose a travel mode.</li>}
            {!locationIsValid && <li>Enter a five-digit Boston ZIP code or a city name.</li>}
            {!willingDistance && <li>Choose a travel distance.</li>}
          </ul>
        </div>
      )}
      <section className="travel-section" aria-labelledby="travel-mode-heading">
        <h2 id="travel-mode-heading">Travel mode</h2>
        <ChoiceCards
          ariaLabel="Choose a travel mode"
          choices={TRAVEL_MODES}
          value={travelMode}
          onChange={(value) => {
            const chosen = value as TravelMode;
            setTravelMode(chosen);
            setShowError(false);
            syncTravel({ travelMode: chosen });
          }}
        />
      </section>
      <div className="travel-fields">
        <label>
          Boston ZIP code or city
          <input
            value={locationInput}
            onChange={(event) => {
              setLocationInput(event.target.value);
              syncTravel({ locationInput: event.target.value });
            }}
            aria-describedby="location-help"
            aria-invalid={showError && !locationIsValid}
            placeholder="For example, 02124 or Dorchester"
          />
        </label>
        <p id="location-help" className="decision-field-help">
          We ask only for a ZIP code or city—not your street address or precise device location.
          Your answer stays in this browser session.
        </p>
        <label>
          Willing distance
          <select
            value={willingDistance ?? ''}
            onChange={(event) => {
              const chosen = Number(event.target.value) || undefined;
              setWillingDistance(chosen);
              if (chosen !== undefined) syncTravel({ willingDistance: chosen });
            }}
            aria-invalid={showError && !willingDistance}
          >
            <option value="">Choose a distance</option>
            <option value="1">Up to 1 mile</option>
            <option value="3">Up to 3 miles</option>
            <option value="5">Up to 5 miles</option>
            <option value="10">Up to 10 miles</option>
            <option value="20">Up to 20 miles</option>
          </select>
        </label>
      </div>
      {/* The sticky action bar holds Show my options, which runs `continueJourney` from step 5. */}
      <StickyActionBar ariaLabel="Show my options">
        <button className="decision-button" type="button" onClick={continueJourney}>
          Show my options
        </button>
      </StickyActionBar>
    </DecisionLayout>
  );
}
