/**
 * @fileoverview results.tsx
 *
 * The list of places that fits the visitor's answers, with a map beside it or below it.
 *
 * List and map always show the same places in the same order. Pick one in the list and the map
 * shows it, and the other way around.
 */

import type { LocationId } from '../lib/types';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  adaptRepairOptions,
  DecisionEmptyState,
  DecisionLayout,
  firstIncompleteRoute,
  getJourneyState,
  goalPresentation,
  itemCategory,
  optionFacts,
  parseDecisionSearchParams,
  resultQueriesForGoal,
  ResultCards,
  resultSummaryLine,
  RecycleCoverage,
  ReuseCoverage,
  reuseActivitySentence,
  saveSharedSearch,
  sharedResultsSearch,
  useJourneyState,
  type CostGroup,
  type RepairOption,
} from '../decision';
import MapView from '../components/MapView';
import MapLegend from '../components/MapLegend';
import ResultsSheet from '../components/ResultsSheet';
import ViewSwitch, { type ResultsView } from '../components/ViewSwitch';
import { COST_GROUP_WORDS, MARKER_COLORS, MARKER_LABELS } from '../lib/types';
import { getLocations, isServiceMissing, NO_PROVIDER_LIST } from '../lib/api';
import { withReference } from '../lib/errors/errorCatalog';
import { personaFromJourney } from '../personas/persona';
import { recordSearch } from '../personas/visit';

/**
 * Puts this page at `/results`.
 *
 * Before it opens, the answers in the address go onto the notepad. An address without answers
 * gets them from the notepad, so it can be shared as it is.
 */
export const Route = createFileRoute('/results')({
  validateSearch: (search) => parseDecisionSearchParams(search),
  beforeLoad: ({ search }) => {
    // Say "saved" or "not saved" every time. The router would otherwise hold on to its last
    // answer.
    if (!saveSharedSearch(search)) return { linkNotSaved: true };
    const shared = sharedResultsSearch(search, getJourneyState());
    if (shared) throw redirect({ to: '/results', search: shared, replace: true });
    return { linkNotSaved: false };
  },
  component: ResultsRoute,
});

/**
 * Opens the list, or explains that a link could not be opened. That happens when the browser
 * refuses to store anything. Showing a list for older answers would be wrong and look right.
 */
function ResultsRoute() {
  const navigate = useNavigate();
  const journey = useJourneyState();
  const { linkNotSaved } = Route.useRouteContext();

  // The browser refused to store the answers from this link. The notepad still has older ones,
  // and a list for those would mislead.
  if (linkNotSaved) {
    return (
      <DecisionLayout onBack={() => void navigate({ to: '/' })} backLabel="Back to start">
        <DecisionEmptyState
          title="This link did not open"
          actionLabel="Try again"
          onAction={() => window.location.reload()}
        >
          <p>
            This browser did not save the answers in the link, so this page shows no list. Free some
            browser storage, or allow storage for this site, then try again.
          </p>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  // Other answers mean a fresh page. Without the key, the old filter and position would stay
  // behind.
  return <ResultsPage key={JSON.stringify(journey)} />;
}

/** What the list is narrowed to: every cost, or one. */
type CostFilter = 'all' | CostGroup;
/** The buttons above the list that jump to a part of it. */
type Chip = 'all' | 'free' | 'paid';

/** How many places appear at a time. "Show more" adds the next ten. */
const PAGE_SIZE = 10;

/**
 * Gets the places, sorts them into cards, and draws the page.
 *
 * It also remembers how far down the visitor was. Someone who looks at a place and comes back
 * finds the list as they left it.
 */
function ResultsPage() {
  const navigate = useNavigate();
  const journey = useJourneyState();
  const [options, setOptions] = useState<RepairOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [costFilter, setCostFilter] = useState<CostFilter>('all');
  // The page opens with the list. The map is one press away.
  const [view, setView] = useState<ResultsView>('list');
  /** Finds out how many places were showing before the visitor opened one of them. */
  const readRestoredCount = (): number | null => {
    try {
      const raw = window.sessionStorage.getItem('results-shown-count');
      const parsed = raw === null ? null : Number(raw);
      return parsed !== null && Number.isFinite(parsed) && parsed >= PAGE_SIZE ? parsed : null;
    } catch {
      return null;
    }
  };
  // How many places were showing before the visitor opened one of them. It is read once, at the
  // very start.
  const restoredCountRef = useRef<number | null>(null);
  if (restoredCountRef.current === null) {
    restoredCountRef.current = readRestoredCount();
  }
  const [shownCount, setShownCount] = useState(() => restoredCountRef.current ?? PAGE_SIZE);
  const [activeChip, setActiveChip] = useState<Chip>('all');
  // The chosen place. List and map both find it by its name tag.
  const [selectedLocationId, setSelectedLocationId] = useState<LocationId | null>(null);
  // Turns `true` when the distances were measured from the visitor's ZIP code. For a town name
  // we have no distances, and the page says so.
  const [zipDistances, setZipDistances] = useState(false);
  const presentation = goalPresentation(journey.goal);
  const switchButtonRef = useRef<HTMLButtonElement | null>(null);
  const mapAreaRef = useRef<HTMLDivElement>(null);
  // How much room is left for the map on a phone.
  const [mapAreaHeight, setMapAreaHeight] = useState<number | null>(null);
  // From 769 pixels on, list and map stand next to each other. `decision.css` uses the same
  // number, so change both together.
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 769px)').matches,
  );

  /**
   * Notices when the window becomes wider or narrower, for example when a tablet is turned. A
   * wide screen has room for the list and the map together.
   */
  useEffect(() => {
    const query = window.matchMedia('(min-width: 769px)');
    /** Notes the new width. */
    const onChange = () => setIsDesktop(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  /** Forgets the remembered count after using it once, so the next visit starts at the top. */
  useEffect(() => {
    try {
      window.sessionStorage.removeItem('results-shown-count');
    } catch {
      // The browser refused, so there was nothing to forget.
    }
  }, []);

  /**
   * Gets the places from the server. When an answer is still missing, it goes to that question
   * first.
   *
   * With a ZIP code we ask for places near it, so each card can show a distance.
   */
  useEffect(() => {
    const incompleteRoute = firstIncompleteRoute(journey);
    if (incompleteRoute) {
      void navigate({ to: incompleteRoute, replace: true });
      return;
    }
    recordSearch(personaFromJourney(journey), journey.locationInput);

    // Ask for everything in one go. Asking for each service on its own could miss places and
    // bring others twice. The page keeps the best hundred.
    const activities = resultQueriesForGoal(journey.goal)
      .map((query) => query.activity)
      .join(',');
    const zip = /^\d{5}$/.test(journey.locationInput.trim())
      ? journey.locationInput.trim()
      : undefined;

    let cancelled = false;
    /**
     * Asks the server for the places. If it cannot work with the ZIP code, it asks again
     * without one, because a list without distances is better than no list.
     */
    const load = async () => {
      try {
        let response;
        let usedZip = false;
        if (zip) {
          try {
            // The server measures from the ZIP code and sends the closest first. We give no
            // limit, so places farther away are not lost.
            response = await getLocations({ activity: activities, zipcode: zip, all: true });
            usedZip = true;
          } catch {
            // Something about the ZIP code did not work. A list without distances is better
            // than none.
            response = await getLocations({ activity: activities, all: true });
          }
        } else {
          response = await getLocations({ activity: activities, all: true });
        }
        if (cancelled) return;
        setZipDistances(usedZip);
        setOptions(adaptRepairOptions(response.data, journey).slice(0, 100));
      } catch (err) {
        if (!cancelled) {
          setError(
            isServiceMissing(err)
              ? NO_PROVIDER_LIST
              : withReference('We could not load preview listings right now.', err),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [journey, navigate]);

  /** The places that fit the chosen cost. */
  const filteredOptions = useMemo(
    () => options.filter((option) => costFilter === 'all' || option.costGroup === costFilter),
    [costFilter, options],
  );
  /** The part of those that is on the screen. */
  const shownOptions = useMemo(
    () => filteredOptions.slice(0, shownCount),
    [filteredOptions, shownCount],
  );
  const grouped = {
    free: shownOptions.filter((option) => option.costGroup === 'free'),
    paid: shownOptions.filter((option) => option.costGroup === 'paid'),
    unknown: shownOptions.filter((option) => option.costGroup === 'unknown'),
  };
  const groupedFull = {
    free: filteredOptions.filter((option) => option.costGroup === 'free'),
    paid: filteredOptions.filter((option) => option.costGroup === 'paid'),
    unknown: filteredOptions.filter((option) => option.costGroup === 'unknown'),
  };
  // The legend counts all places, so its numbers say what each press would show.
  const groupedAll = {
    free: options.filter((option) => option.costGroup === 'free'),
    paid: options.filter((option) => option.costGroup === 'paid'),
    unknown: options.filter((option) => option.costGroup === 'unknown'),
  };
  const selectedItems = journey.items.map((item) => item.type).join(', ');
  /**
   * Whether the visitor has an item in no group. The list may then hold places that do not take
   * it, and the page says so.
   */
  const hasUncategorisedItem = journey.items.some(
    (item) => itemCategory(item.type) === null,
  );
  /** The place that is picked, as long as it is still in the list. */
  const selectedOption = filteredOptions.find(
    (option) => option.locationId === selectedLocationId,
  );
  const countText =
    shownCount >= filteredOptions.length
      ? `Showing all ${filteredOptions.length} matching providers`
      : `Showing the first ${shownOptions.length} of ${filteredOptions.length} matching providers`;

  // Remember the last filter, to notice when it changes.
  const prevCostFilterRef = useRef(costFilter);
  /**
   * Starts at the first ten again after a new filter or a new search. Coming back from a place
   * is the exception, because the visitor wants to go on where they were.
   */
  useEffect(() => {
    const filterChanged = prevCostFilterRef.current !== costFilter;
    prevCostFilterRef.current = costFilter;
    if (filterChanged) {
      setShownCount(PAGE_SIZE);
      return;
    }
    if (restoredCountRef.current !== null) {
      if (options.length > 0) restoredCountRef.current = null;
      return;
    }
    setShownCount(PAGE_SIZE);
  }, [costFilter, options]);

  /** Lets go of the picked place when a filter removes it from the list. */
  useEffect(() => {
    if (selectedLocationId !== null && !selectedOption) {
      setSelectedLocationId(null);
    }
  }, [selectedLocationId, selectedOption]);

  /**
   * Measures how much room is left for the map on a phone. We measure instead of guessing, so
   * the panel with the list can never cover the top bar.
   */
  useLayoutEffect(() => {
    if (view !== 'map' || isDesktop) {
      setMapAreaHeight(null);
      return;
    }
    /** Works out the height that is left. */
    const measure = () => {
      const top = mapAreaRef.current?.getBoundingClientRect().top ?? 0;
      setMapAreaHeight(Math.max(320, window.innerHeight - top));
    };
    measure();
    const settle = window.setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener('resize', measure);
    };
  }, [view, isDesktop]);

  /** Opens a place, after noting how far down the list the visitor was. */
  const viewOption = (option: RepairOption) => {
    try {
      window.sessionStorage.setItem('results-scroll-y', String(window.scrollY));
      window.sessionStorage.setItem('results-shown-count', String(shownCount));
    } catch {
      // The browser refused. The visitor then comes back to the top of the list.
    }
    void navigate({ to: '/options/$optionId', params: { optionId: option.id } });
  };

  /**
   * Picks a place, from the list or from the map.
   *
   * - From the list: the map opens and shows it.
   * - From the map: the list scrolls to it. If it is further down than what is showing, more
   *   places are added first.
   */
  const selectOption = (option: RepairOption, source: 'list' | 'map') => {
    setSelectedLocationId(option.locationId);
    if (source === 'list') {
      if (view === 'list') setView('map');
    } else {
      const index = filteredOptions.findIndex(
        (candidate) => candidate.locationId === option.locationId,
      );
      if (index >= shownCount) {
        setShownCount(Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE);
      }
      window.setTimeout(() => {
        // Bring the top of the card into view, since that is where the name is. The panel keeps
        // the height the visitor chose. The keyboard moves to the card too.
        const row = document.querySelector<HTMLElement>(
          `[data-result-id="${option.id}"]`,
        );
        row?.scrollIntoView({ behavior: 'auto', block: 'start' });
        row?.focus({ preventScroll: true });
      }, 60);
    }
  };

  /** The places for the map. They are the ones showing in the list, in the same colors. */
  const mapLocations = shownOptions.map((option) => ({
    id: option.locationId,
    lat: option.coordinates.lat,
    lng: option.coordinates.lng,
    type:
      option.costGroup === 'free'
        ? 'community'
        : option.costGroup === 'paid'
          ? 'professional'
          : 'unknown',
    name: option.name,
    service: `${option.optionType}, ${COST_GROUP_WORDS[option.costGroup] ?? 'cost to confirm'}`,
    address: option.address,
  }));

  /** Runs when a place is picked on the map. */
  const handleMarkerClick = (locationId: LocationId) => {
    const option = filteredOptions.find((candidate) => candidate.locationId === locationId);
    if (option) selectOption(option, 'map');
  };

  /** Runs when a group of places cannot be spread out any further, and picks the first of them. */
  const handleClusterFocusFirst = (locationIds: LocationId[]) => {
    const option = filteredOptions.find(
      (candidate) => candidate.locationId === locationIds[0],
    );
    if (option) selectOption(option, 'map');
  };

  /** The box for narrowing the list by cost. The list view and the wide map view share it. */
  const refineControls = (
    <section className="result-controls" aria-labelledby="refine-results-heading">
      <div>
        <h2 id="refine-results-heading">Refine this list</h2>
        <label>
          Cost information
          <select
            value={costFilter}
            onChange={(event) => setCostFilter(event.target.value as CostFilter)}
          >
            <option value="all">All cost groups</option>
            <option value="free">Confirmed free</option>
            <option value="paid">Paid</option>
            <option value="unknown">Cost to confirm</option>
          </select>
        </label>
      </div>
    </section>
  );

  /**
   * Jumps to the free or the paid places. It hides nothing. If that part is not showing yet, it
   * adds more places first.
   */
  const jumpToChip = (chip: Chip) => {
    setActiveChip(chip);
    if (chip === 'all') {
      document
        .querySelector('.results-sheet__content')
        ?.scrollTo({ top: 0, behavior: 'auto' });
      document.querySelector('#result-count-line')?.scrollIntoView({ behavior: 'auto' });
      return;
    }
    const group = chip === 'free' ? groupedFull.free : groupedFull.paid;
    if (group.length === 0) return;
    const headingId = chip === 'free' ? 'free-options-heading' : 'paid-options-heading';
    const firstIndex = filteredOptions.findIndex(
      (candidate) => candidate.id === group[0].id,
    );
    if (firstIndex >= shownCount) {
      setShownCount(Math.ceil((firstIndex + 1) / PAGE_SIZE) * PAGE_SIZE);
    }
    window.setTimeout(() => {
      document.getElementById(headingId)?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 60);
  };

  /**
   * Turns places into cards. Someone who wants to pass an item on also reads how each place
   * would reuse it.
   */
  const cardResults = (group: RepairOption[]) =>
    group.map((option) => {
      // Say how this place would reuse the item.
      const activitySentence =
        journey.goal === 'reuse' ? reuseActivitySentence(option.activities) : undefined;
      const facts = optionFacts(option).map((label) => ({ label }));
      if (activitySentence) facts.push({ label: activitySentence });
      return {
        id: option.id,
        name: option.name,
        type: option.optionType,
        summary: option.address,
        facts,
      };
    });

  /**
   * The lines of the legend. Each number shows how many places the visitor would see by
   * pressing that line.
   */
  const legendCategories = (
    [
      ['free', 'community'],
      ['paid', 'professional'],
      ['unknown', 'unknown'],
    ] as const
  )
    .map(([group, type]) => {
      const count = groupedAll[group].length;
      if (count === 0) return null;
      return {
        key: group,
        color: MARKER_COLORS[type] ?? MARKER_COLORS.default,
        label: MARKER_LABELS[type] ?? group,
        count,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  /**
   * The list itself. The list view and the map view both use this one, so they can never show
   * different things.
   */
  const listBody = (
    <>
      {/* We cannot tell which places take this item. The page says it here, and every card
          says it again. */}
      {hasUncategorisedItem && (
        <p className="acceptance-warning" role="note">
          <strong>Your item has no category:</strong> these results are not filtered by what
          each place takes, so a place listed here may not take your item — not confirmed, call
          first before you go.
        </p>
      )}
      {/* All eight ways to reuse something, with the number of places for each. */}
      {journey.goal === 'reuse' && <ReuseCoverage options={options} />}
      {/* How many places recycle each item. When there are none, it says so and offers
          another way. */}
      {journey.goal === 'recycle' && <RecycleCoverage options={options} />}
      <p className="result-summary-line">
        {resultSummaryLine(journey)}{' '}
        <button
          type="button"
          className="decision-text-button result-summary-edit"
          onClick={() => void navigate({ to: '/decision/travel' })}
        >
          Edit search
        </button>
      </p>
      <p className="result-count-line" id="result-count-line" aria-live="polite">
        {countText}
      </p>
      <div className="result-chips" role="group" aria-label="Jump to a section">
        {(
          [
            ['all', 'All'],
            ['free', 'Free'],
            ['paid', 'Paid'],
          ] as const
        ).map(([chip, label]) => {
          const groupCount =
            chip === 'all'
              ? filteredOptions.length
              : chip === 'free'
                ? groupedFull.free.length
                : groupedFull.paid.length;
          return (
            <button
              key={chip}
              type="button"
              className="result-chip"
              aria-pressed={activeChip === chip}
              disabled={groupCount === 0}
              onClick={() => jumpToChip(chip)}
            >
              {label}
            </button>
          );
        })}
      </div>
      {/* The legend does the same as the filter above. */}
      <MapLegend
        categories={legendCategories}
        activeKey={costFilter === 'all' ? null : costFilter}
        onSelect={(key) => setCostFilter(key === null ? 'all' : (key as CostFilter))}
        inFlow
      />
      {journey.goal === 'repair' && costFilter === 'all' && groupedFull.free.length === 0 && (
        <section className="result-group-empty" aria-labelledby="free-heading">
          <h2 id="free-heading">Free options</h2>
          <p>
            No free repair option is confirmed in the current preview data. We will not label an
            unknown price as free.
          </p>
        </section>
      )}
      {grouped.free.length > 0 && (
        <ResultCards
          heading="Free options"
          headingId="free-options-heading"
          results={cardResults(grouped.free)}
          selectedId={selectedOption?.id}
          onHighlight={(result) => {
            const option = grouped.free.find((candidate) => candidate.id === result.id);
            if (option) selectOption(option, 'list');
          }}
          onSelect={(result) =>
            viewOption(grouped.free.find((option) => option.id === result.id)!)
          }
        />
      )}
      {grouped.paid.length > 0 && (
        <ResultCards
          heading="Paid options"
          headingId="paid-options-heading"
          results={cardResults(grouped.paid)}
          selectedId={selectedOption?.id}
          onHighlight={(result) => {
            const option = grouped.paid.find((candidate) => candidate.id === result.id);
            if (option) selectOption(option, 'list');
          }}
          onSelect={(result) =>
            viewOption(grouped.paid.find((option) => option.id === result.id)!)
          }
        />
      )}
      {grouped.unknown.length > 0 && (
        <ResultCards
          heading={
            journey.goal === 'repair'
              ? 'Cost to confirm'
              : `${presentation.optionNoun} options — cost to confirm`
          }
          headingId="unknown-cost-options-heading"
          results={cardResults(grouped.unknown)}
          selectedId={selectedOption?.id}
          onHighlight={(result) => {
            const option = grouped.unknown.find((candidate) => candidate.id === result.id);
            if (option) selectOption(option, 'list');
          }}
          onSelect={(result) =>
            viewOption(grouped.unknown.find((option) => option.id === result.id)!)
          }
        />
      )}
      {shownCount < filteredOptions.length && (
        <button
          type="button"
          className="decision-button decision-button--secondary decision-show-more"
          onClick={() => setShownCount((count) => count + PAGE_SIZE)}
        >
          Show more
        </button>
      )}
    </>
  );

  const hasResults = !loading && !error && options.length > 0 && filteredOptions.length > 0;
  // Keep the switch even when the filter leaves nothing. The visitor needs a way back.
  const showSwitch = !loading && !error && options.length > 0;

  return (
    <DecisionLayout
      mainClassName={`decision-main--wide${view === 'map' && !isDesktop ? ' decision-main--mapview' : ''}${view === 'map' && isDesktop ? ' decision-main--split' : ''}`}
      onBack={() => void navigate({ to: '/decision/travel' })}
      backLabel="Back to travel preferences"
      restoreScrollKey="results-scroll-y"
    >
      {(view === 'list' || isDesktop) && (
        <>
          <p className="decision-kicker">
            {presentation.optionNoun} options for {selectedItems || 'your items'}
          </p>
          <h1 className="decision-title">{presentation.resultTitle}</h1>
          <p className="decision-intro">
            This is a list-first preview. Contact each provider to confirm your exact item, price,
            timing, registration needs, and availability before making a trip.
          </p>
          <div className="preview-notice" role="note">
            <strong>Preview data:</strong> Listings are not endorsements. Results are capped at 100
            relevant locations.{' '}
            {zipDistances ? (
              <>
                Distances are straight-line distances from the centre of your ZIP, nearest first
                inside each cost group.
                {journey.willingDistance !== undefined
                  ? ` Providers within ${journey.willingDistance} ${journey.willingDistance === 1 ? 'mile' : 'miles'} come first; farther ones still appear below them.`
                  : ''}{' '}
                Unknown details stay clearly marked.
              </>
            ) : (
              'Distance cannot yet be calculated from your ZIP or city, and unknown details stay clearly marked.'
            )}
          </div>
        </>
      )}

      {showSwitch && (
        <ViewSwitch
          view={view}
          onChange={setView}
          checkedButtonRef={(el) => {
            switchButtonRef.current = el;
          }}
        />
      )}

      {loading && (
        <div className="decision-loading" role="status">
          Loading {presentation.optionNoun} options…
        </div>
      )}
      {error && (
        <DecisionEmptyState
          title="The listings did not load"
          actionLabel={error === NO_PROVIDER_LIST ? undefined : 'Try again'}
          onAction={() => window.location.reload()}
        >
          <p>{error} Your answers are still saved for this browser session.</p>
        </DecisionEmptyState>
      )}
      {!loading && !error && options.length === 0 && (
        <DecisionEmptyState title={presentation.noMatchTitle}>
          <p>
            Your answers are saved. Try changing the item description or choose another circular
            path.
          </p>
          {hasUncategorisedItem && (
            <p className="acceptance-warning" role="note">
              <strong>Your item has no category:</strong> these results are not filtered by what
              each place takes, so a place listed here may not take your item — not confirmed,
              call first before you go.
            </p>
          )}
          {/* Show what we looked for, even when nothing was found. */}
          {journey.goal === 'reuse' && <ReuseCoverage options={options} />}
          {/* Show what we looked for, and suggest repairing or passing it on instead. */}
          {journey.goal === 'recycle' && <RecycleCoverage options={options} />}
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button"
              type="button"
              onClick={() => void navigate({ to: '/decision/items' })}
            >
              Change items
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Choose another goal
            </button>
          </div>
        </DecisionEmptyState>
      )}
      {!loading && !error && options.length > 0 && filteredOptions.length === 0 && (
        <DecisionEmptyState
          title="No options match this filter"
          actionLabel="Show all options"
          onAction={() => setCostFilter('all')}
        >
          <p>Try another cost group. Your earlier answers will not change.</p>
        </DecisionEmptyState>
      )}

      {view === 'list' && hasResults && (
        <>
          {refineControls}
          {listBody}
        </>
      )}

      {view === 'map' && hasResults && isDesktop && (
        <div className="results-desktop-split">
          {/* The map comes first for the Tab key and for screen readers. The stylesheet
              puts the list on the left for the eye. */}
          <div className="results-desktop-split__map">
            <MapView
              className="results-mapview__canvas"
              locations={mapLocations}
              mapLabel="Map of providers that match your answers. The list beside it has the same providers in text."
              selectedLocationId={selectedLocationId}
              onMarkerClick={handleMarkerClick}
              onClusterFocusFirst={handleClusterFocusFirst}
            />
          </div>
          <div className="results-desktop-split__list">
            {refineControls}
            {listBody}
          </div>
        </div>
      )}

      {view === 'map' && hasResults && !isDesktop && (
        <div className="results-mapview">
          {/* Lets people with a keyboard skip all the markers and go straight to the list. */}
          <a
            className="skip-to-list-link"
            href="#results-sheet"
            onClick={(event) => {
              event.preventDefault();
              document
                .querySelector<HTMLElement>('.results-sheet__count')
                ?.focus({ preventScroll: true });
            }}
          >
            Skip to results list
          </a>
          <div
            className="results-mapview__map"
            ref={mapAreaRef}
            style={mapAreaHeight !== null ? { height: `${mapAreaHeight}px` } : undefined}
          >
            {mapAreaHeight !== null && (
              <MapView
                className="results-mapview__canvas"
                locations={mapLocations}
                mapLabel="Map of providers that match your answers. The list in the sheet below has the same providers in text."
                selectedLocationId={selectedLocationId}
                onMarkerClick={handleMarkerClick}
                onClusterFocusFirst={handleClusterFocusFirst}
              />
            )}
            <ResultsSheet
              countText={countText}
              onEscapeToSwitch={() => switchButtonRef.current?.focus()}
            >
              {listBody}
            </ResultsSheet>
          </div>
        </div>
      )}

    </DecisionLayout>
  );
}
