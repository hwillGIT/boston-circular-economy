/**
 * @fileoverview search.tsx
 *
 * The results of the search page: places near a ZIP code, with a map.
 *
 * It looks a lot like `results.tsx`. The difference is where the wishes come from. There they
 * come from the questions, and here everything is in the address.
 */

import type { LocationId } from '../lib/types';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  adaptSearchOptions,
  checkSearchParams,
  DecisionEmptyState,
  DecisionLayout,
  optionFacts,
  parseSearchParams,
  ResultCards,
  ReuseCoverage,
  reuseActivitySentence,
  serviceTypeTitle,
  type CostGroup,
  type RepairOption,
  type ValidSearchParams,
  searchCountSentence,
} from '../decision';
import MapView from '../components/MapView';
import MapLegend from '../components/MapLegend';
import ViewSwitch, { type ResultsView } from '../components/ViewSwitch';
import { COST_GROUP_WORDS, MARKER_COLORS, MARKER_LABELS } from '../lib/types';
import { getLocations, isServiceMissing, NO_PROVIDER_LIST } from '../lib/api';
import { getJourneyState } from '../decision/journeyState';
import { personaFromSearch } from '../personas/persona';
import { recordSearch } from '../personas/visit';

/** Puts this page at `/search` and reads its address. */
export const Route = createFileRoute('/search')({
  validateSearch: (search) => parseSearchParams(search),
  component: SearchPage,
});

/** How many places appear at a time. "Show more" adds the next ten. */
const FIRST_PAGE_SIZE = 10;

/** What the list is narrowed to: every cost, or one. */
type CostFilter = 'all' | CostGroup;

/**
 * Checks the address, gets the places, and draws the page. A broken address gets a list of what
 * is wrong with it.
 */
function SearchPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const searchKey = JSON.stringify(search);
  /** The verdict on the address. It is worked out again only when the address changes. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const check = useMemo(() => checkSearchParams(search), [searchKey]);
  const [options, setOptions] = useState<RepairOption[]>([]);
  // How many places the server sent, and how many it has.
  const [loaded, setLoaded] = useState(0);
  const [total, setTotal] = useState(0);
  const [shownCount, setShownCount] = useState(FIRST_PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // The page opens with the list. The map is one press away.
  const [view, setView] = useState<ResultsView>('list');
  // The chosen place. List and map both find it by its name tag.
  const [selectedLocationId, setSelectedLocationId] = useState<LocationId | null>(null);
  // The cost picked in the legend.
  const [costFilter, setCostFilter] = useState<CostFilter>('all');
  // From 769 pixels on, list and map stand next to each other. `decision.css` uses the same
  // number, so change both together.
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 769px)').matches,
  );
  const mapAreaRef = useRef<HTMLDivElement>(null);
  // How much room is left for the map on a phone.
  const [mapAreaHeight, setMapAreaHeight] = useState<number | null>(null);

  /**
   * Notices when the window becomes wider or narrower. A wide screen has room for the list and
   * the map together.
   */
  useEffect(() => {
    const query = window.matchMedia('(min-width: 769px)');
    /** Notes the new width. */
    const onChange = () => setIsDesktop(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  /**
   * Gets the places from the server for each new search. An answer that arrives after the
   * visitor has moved on is ignored.
   */
  useEffect(() => {
    if (!check.valid) {
      setLoading(false);
      return;
    }
    const params: ValidSearchParams = check.params;
    recordSearch(personaFromSearch(params, getJourneyState()), params.zipcode);
    // Turns `true` when a newer search takes over. The answer to this one is then ignored.
    let cancelled = false;
    setLoading(true);
    setError('');
    // Start at the top of the new list.
    setShownCount(FIRST_PAGE_SIZE);
    getLocations({
      'service-type': params.serviceType,
      category: params.category,
      zipcode: params.zipcode,
      radius: params.radius,
      limit: 100,
    })
      .then((response) => {
        if (cancelled) return;
        setLoaded(response.data.length);
        setTotal(response.meta.total);
        setOptions(adaptSearchOptions(response.data, params.serviceType, params.category));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // No places near this ZIP code is something else than a broken server, and gets its own
        // sentence.
        const message = err instanceof Error ? err.message : '';
        if (/not covered by the listings/.test(message)) {
          setError(
            `We do not have listings under ZIP ${params.zipcode} yet, so we cannot work out distances from it. Try a Boston-area ZIP, or go back and choose another search.`,
          );
        } else if (isServiceMissing(err)) {
          setError(NO_PROVIDER_LIST);
        } else {
          setError('We could not load listings right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [check]);

  /** Measures how much room is left for the map on a phone. */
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

  /** The places that fit the chosen cost. */
  const filteredOptions = useMemo(
    () => options.filter((option) => costFilter === 'all' || option.costGroup === costFilter),
    [costFilter, options],
  );
  /** The place that is picked, as long as it is still in the list. */
  const selectedOption = filteredOptions.find(
    (option) => option.locationId === selectedLocationId,
  );

  /** Lets go of the picked place when a filter removes it from the list. */
  useEffect(() => {
    if (selectedLocationId !== null && !selectedOption) {
      setSelectedLocationId(null);
    }
  }, [selectedLocationId, selectedOption]);

  /** Opens a place and takes the search along, so "back" returns to the same list. */
  const viewOption = (option: RepairOption) => {
    void navigate({ to: '/options/$optionId', params: { optionId: option.id }, search });
  };

  // The address does not work. Say what is wrong and where to go instead.
  if (!check.valid) {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={() => void navigate({ to: '/decision/goal' })}
        backLabel="Back to decide"
      >
        <p className="decision-kicker">Search</p>
        <h1 className="decision-title">This search link needs a fix</h1>
        <DecisionEmptyState title="We could not run this search">
          <p>Something is missing or wrong in the link:</p>
          <ul>
            {check.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          <p>
            A working search link looks like this: a five-digit ZIP code, a distance in miles, an
            item category, and a service type of repair, reuse, or donate.
          </p>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/' })}
            >
              Start over
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  const params = check.params;
  /** Narrows the list to one cost, and starts at the top again. */
  const applyCostFilter = (filter: CostFilter) => {
    setCostFilter(filter);
    setShownCount(FIRST_PAGE_SIZE);
  };
  // Show the first ten. Each press on "Show more" adds ten.
  const shown = filteredOptions.slice(0, shownCount);
  const allShown = shown.length >= filteredOptions.length;
  const grouped = {
    free: shown.filter((option) => option.costGroup === 'free'),
    paid: shown.filter((option) => option.costGroup === 'paid'),
    unknown: shown.filter((option) => option.costGroup === 'unknown'),
  };
  // The legend counts all places, so its numbers say what each press would show.
  const groupedAll = {
    free: options.filter((option) => option.costGroup === 'free'),
    paid: options.filter((option) => option.costGroup === 'paid'),
    unknown: options.filter((option) => option.costGroup === 'unknown'),
  };
  const countSentence = searchCountSentence({
    shown: shown.length,
    listed: filteredOptions.length,
    loaded,
    total,
    pageSize: FIRST_PAGE_SIZE,
  });
  // Repeat the search in one sentence.
  const searchContext = `Near ZIP ${params.zipcode}, within ${params.radius} ${
    params.radius === 1 ? 'mile' : 'miles'
  }${params.category ? `, for ${params.category}` : ', for all item types'}.`;

  /**
   * Picks a place, from the list or from the map.
   *
   * - From the list: the map opens and shows it.
   * - From the map: the list scrolls to it, and adds more places first when it is further down.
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
        setShownCount(Math.ceil((index + 1) / FIRST_PAGE_SIZE) * FIRST_PAGE_SIZE);
      }
      window.setTimeout(() => {
        const row = document.querySelector<HTMLElement>(
          `[data-result-id="${option.id}"]`,
        );
        row?.scrollIntoView({ behavior: 'auto', block: 'start' });
        row?.focus({ preventScroll: true });
      }, 60);
    }
  };

  /** The places for the map. They are the ones showing in the list, in the same colors. */
  const mapLocations = shown.map((option) => ({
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
   * Turns places into cards. Someone who searched for reuse also reads how each place would
   * reuse the item.
   */
  const cardResults = (group: RepairOption[]) =>
    group.map((option) => {
      const activitySentence =
        params.serviceType === 'reuse' ? reuseActivitySentence(option.activities) : undefined;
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
   * The list itself. The list view and the map view both use this one, so they can never show
   * different things.
   */
  const listBody = (
    <div id="search-results-list" tabIndex={-1}>
      {/* Without a group of items we cannot tell what a place takes, so remind the visitor
          to call first. */}
      {params.category === undefined && (
        <p className="acceptance-warning" role="note">
          <strong>No item category was given:</strong> these results are not filtered by what
          each place takes, so a place listed here may not take your item — not confirmed, call
          first before you go.
        </p>
      )}

      {/* All eight ways to reuse something, with the number of places for each. */}
      {params.serviceType === 'reuse' && <ReuseCoverage options={options} />}

      {/* Pressing the active line again shows everything. */}
      <MapLegend
        categories={legendCategories}
        activeKey={costFilter === 'all' ? null : costFilter}
        onSelect={(key) => applyCostFilter(key === null ? 'all' : (key as CostFilter))}
        inFlow
      />

      {grouped.free.length === 0 && params.serviceType === 'repair' && costFilter === 'all' && (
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
          heading="Cost to confirm"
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
      {!allShown && (
        <button
          className="decision-button decision-button--secondary decision-show-more"
          type="button"
          onClick={() =>
            setShownCount((count) => Math.min(count + FIRST_PAGE_SIZE, filteredOptions.length))
          }
        >
          Show more
        </button>
      )}
    </div>
  );

  const hasResults = !loading && !error && shown.length > 0;
  // Keep the switch even when the filter leaves nothing. The visitor needs a way back.
  const showSwitch = !loading && !error && options.length > 0;

  return (
    <DecisionLayout
      mainClassName={`decision-main--wide${view === 'map' && isDesktop ? ' decision-main--split' : ''}`}
      onBack={() => void navigate({ to: '/decision/goal' })}
      backLabel="Back to decide"
    >
      <p className="decision-kicker">{serviceTypeTitle(params.serviceType)}</p>
      <h1 className="decision-title">{serviceTypeTitle(params.serviceType)}</h1>
      <p className="decision-intro">
        {searchContext} Contact each provider to confirm your exact item, price, timing,
        registration needs, and availability before making a trip.
      </p>
      <div className="preview-notice" role="note">
        <strong>Preview data:</strong> Listings are not endorsements. Distances are straight-line
        distances from the centre of your ZIP.
        {countSentence && ` ${countSentence}`}
        {` Unknown details stay clearly marked.`}
      </div>

      {showSwitch && <ViewSwitch view={view} onChange={setView} />}

      {loading && (
        <div className="decision-loading" role="status">
          Loading {params.serviceType} options…
        </div>
      )}
      {error && (
        <DecisionEmptyState
          title="The listings did not load"
          actionLabel={error === NO_PROVIDER_LIST ? undefined : 'Try again'}
          onAction={() => window.location.reload()}
        >
          <p>{error}</p>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
          </div>
        </DecisionEmptyState>
      )}
      {!loading && !error && options.length === 0 && (
        <DecisionEmptyState title="No match is available in the preview data">
          <p>
            No {params.serviceType} provider is listed
            {params.category ? ` for ${params.category}` : ''} near ZIP {params.zipcode} in the
            preview data. Try another service type or item category.
          </p>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/' })}
            >
              Start over
            </button>
          </div>
        </DecisionEmptyState>
      )}
      {!loading && !error && options.length > 0 && filteredOptions.length === 0 && (
        <DecisionEmptyState
          title="No options match this filter"
          actionLabel="Show all options"
          onAction={() => applyCostFilter('all')}
        >
          <p>Try another cost group. Your search will not change.</p>
        </DecisionEmptyState>
      )}

      {view === 'list' && hasResults && listBody}

      {view === 'map' && hasResults && isDesktop && (
        <div className="results-desktop-split">
          {/* The map comes first for the Tab key and for screen readers. The stylesheet
              puts the list on the left for the eye. */}
          <div className="results-desktop-split__map">
            <MapView
              className="results-mapview__canvas"
              locations={mapLocations}
              mapLabel="Map of providers that match your search. The list beside it has the same providers in text."
              selectedLocationId={selectedLocationId}
              onMarkerClick={handleMarkerClick}
              onClusterFocusFirst={handleClusterFocusFirst}
            />
          </div>
          <div className="results-desktop-split__list">{listBody}</div>
        </div>
      )}

      {view === 'map' && hasResults && !isDesktop && (
        <div className="results-mapview">
          {/* Lets people with a keyboard skip all the markers and go straight to the list. */}
          <a
            className="skip-to-list-link"
            href="#search-results-list"
            onClick={(event) => {
              event.preventDefault();
              const list = document.getElementById('search-results-list');
              list?.scrollIntoView({ behavior: 'auto', block: 'start' });
              list?.focus({ preventScroll: true });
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
                mapLabel="Map of providers that match your search. The list below has the same providers in text."
                selectedLocationId={selectedLocationId}
                onMarkerClick={handleMarkerClick}
                onClusterFocusFirst={handleClusterFocusFirst}
              />
            )}
          </div>
          {listBody}
        </div>
      )}
    </DecisionLayout>
  );
}
