/**
 * Renders the provider search page with a list view and a map view, for the route id `/search`.
 *
 * The URL carries four params: ZIP code, radius, item category, and service type. The page lists
 * the matching providers, grouped by cost, with a legend filter. A `LIST` and `MAP` switch shows
 * the list alone, or beside the map on a desktop width and below it on a narrow width. The list
 * and the map share one selected provider, identified by `locationId`.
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

/**
 * Declares the route for `/search`.
 *
 * `validateSearch` runs {@link parseSearchParams}, which keeps raw values so that the page can
 * name each bad param. The page component is {@link SearchPage}.
 */
export const Route = createFileRoute('/search')({
  validateSearch: (search) => parseSearchParams(search),
  component: SearchPage,
});

/** Counts the providers shown on first paint, and the providers that each `Show more` adds. */
const FIRST_PAGE_SIZE = 10;

/** Names the legend choice: every provider, or one cost group. */
type CostFilter = 'all' | CostGroup;

/**
 * Renders the search results in list view or map view, or the notice for invalid params,
 * loading, an error, or no match.
 *
 * @remarks
 * 1. {@link checkSearchParams} validates the search params on read, and again whenever their
 *    serialized form changes.
 * 2. For valid params, an effect resets the shown count to 10. It then calls `getLocations` with
 *    `service-type`, `category`, `zipcode`, `radius`, and `limit: 100`.
 * 3. A response sets `loaded` from the row count, `total` from `meta.total`, and `options` from
 *    {@link adaptSearchOptions}. {@link searchCountSentence} writes the count in the notice.
 *    A rejection sets `error`. A message that matches `not covered by the listings` gets a
 *    ZIP-specific sentence. A missing route gets the missing-service sentence. Any other rejection
 *    gets the generic load sentence.
 * 4. `filteredOptions` is `options` narrowed by the cost filter. `shown` is the first
 *    `shownCount` rows of `filteredOptions`, and `grouped` splits `shown` by `costGroup`.
 * 5. A provider pick, from a card or from a marker, sets `selectedLocationId`. A pick that leaves
 *    `filteredOptions` clears itself.
 *
 * The cleanup flag `cancelled` drops the result of a request that finished after the params
 * changed.
 */
function SearchPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const searchKey = JSON.stringify(search);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const check = useMemo(() => checkSearchParams(search), [searchKey]);
  const [options, setOptions] = useState<RepairOption[]>([]);
  // The listing rows of the response, and the rows that the search matched.
  const [loaded, setLoaded] = useState(0);
  const [total, setTotal] = useState(0);
  const [shownCount, setShownCount] = useState(FIRST_PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // The LIST and MAP switch. `list` is the starting view. `map` shows the map with the same list
  // beside it on a desktop width and below it on a narrow width.
  const [view, setView] = useState<ResultsView>('list');
  // The picked provider, shared by the list and the map. Both read one filtered set in one
  // order, and the pick is a `locationId`, so the two sides match by id.
  const [selectedLocationId, setSelectedLocationId] = useState<LocationId | null>(null);
  // The legend filters the map and the list to one cost group.
  const [costFilter, setCostFilter] = useState<CostFilter>('all');
  // A desktop width is 769px and above. Map view then shows the list on the left and the map on
  // the right. The breakpoint is written here and in `decision.css` as `@media (width >= 769px)`.
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 769px)').matches,
  );
  const mapAreaRef = useRef<HTMLDivElement>(null);
  // The map area on a narrow width fills the viewport below the header, the notices, and the
  // switch. The measured pixel height is stored here.
  const [mapAreaHeight, setMapAreaHeight] = useState<number | null>(null);

  // Follows the desktop breakpoint: the listener updates `isDesktop` on each change.
  useEffect(() => {
    const query = window.matchMedia('(min-width: 769px)');
    const onChange = () => setIsDesktop(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!check.valid) {
      setLoading(false);
      return;
    }
    const params: ValidSearchParams = check.params;
    recordSearch(personaFromSearch(params, getJourneyState()), params.zipcode);
    // One request carries all four params and the row limit.
    let cancelled = false;
    setLoading(true);
    setError('');
    // A new search starts at the first page.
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
        // The coverage message gets its own sentence.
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

  // Measures the map area in map view on a narrow width. Its height is the viewport height
  // minus the top offset of the area, with a floor of 320px. A layout effect measures before
  // paint, so the map mounts at its final height. The measurement repeats after 300 ms and on
  // each window resize.
  // On a desktop width the split column takes its size from CSS, and the height resets to `null`.
  useLayoutEffect(() => {
    if (view !== 'map' || isDesktop) {
      setMapAreaHeight(null);
      return;
    }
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

  // The cost filter narrows the fetched set. The groups, the markers, and `Show more` slice
  // what remains.
  const filteredOptions = useMemo(
    () => options.filter((option) => costFilter === 'all' || option.costGroup === costFilter),
    [costFilter, options],
  );
  const selectedOption = filteredOptions.find(
    (option) => option.locationId === selectedLocationId,
  );

  // A pick that leaves the filtered list is cleared, so a marker or card highlights only a
  // provider that is in the list.
  useEffect(() => {
    if (selectedLocationId !== null && !selectedOption) {
      setSelectedLocationId(null);
    }
  }, [selectedLocationId, selectedOption]);

  // A card selection opens the provider page `/options/<option id>` with the four search params, so
  // the page reads the listing by this search and can return to it.
  const viewOption = (option: RepairOption) => {
    void navigate({ to: '/options/$optionId', params: { optionId: option.id }, search });
  };

  // View 1: invalid params list each problem and offer links out of the page.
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
  // A new cost filter returns the list to the first 10 rows.
  const applyCostFilter = (filter: CostFilter) => {
    setCostFilter(filter);
    setShownCount(FIRST_PAGE_SIZE);
  };
  // The list is a slice of the filtered set. Each `Show more` tap adds 10 rows below the rows
  // already shown, up to the 100 rows that the request returns at most.
  const shown = filteredOptions.slice(0, shownCount);
  const allShown = shown.length >= filteredOptions.length;
  const grouped = {
    free: shown.filter((option) => option.costGroup === 'free'),
    paid: shown.filter((option) => option.costGroup === 'paid'),
    unknown: shown.filter((option) => option.costGroup === 'unknown'),
  };
  // The legend counts come from the full set, before the cost filter, so each entry counts the
  // providers that selecting it shows. The groups above are filtered.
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
  // The intro sentence: ZIP, radius with its unit, and the category or `all item types`.
  const searchContext = `Near ZIP ${params.zipcode}, within ${params.radius} ${
    params.radius === 1 ? 'mile' : 'miles'
  }${params.category ? `, for ${params.category}` : ', for all item types'}.`;

  // Picks a provider from the list or from the map, then runs the steps for that source.
  // 1. Store the pick as `selectedLocationId`.
  // 2. A list pick in list view switches to map view, where the marker is. A list pick in map
  //    view only highlights.
  // 3. A map pick finds the row in `filteredOptions`. A row past `shownCount` raises the count to
  //    the next multiple of 10 that includes it.
  // 4. After 60 ms the page scrolls to the row with `data-result-id` and focuses it.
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

  // The marker set is the `shown` slice, in list order. A free provider is `community`, a paid
  // provider is `professional`, and an unknown cost is `unknown`. The marker `service` text is
  // the option type and the cost words, with `cost to confirm` as the fallback.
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

  // A marker click selects the matching option as a map pick.
  const handleMarkerClick = (locationId: LocationId) => {
    const option = filteredOptions.find((candidate) => candidate.locationId === locationId);
    if (option) selectOption(option, 'map');
  };

  // A cluster at the maximum zoom is fully expanded, so activation selects the first provider
  // of the cluster as a map pick. That pick scrolls to its row and focuses it.
  const handleClusterFocusFirst = (locationIds: LocationId[]) => {
    const option = filteredOptions.find(
      (candidate) => candidate.locationId === locationIds[0],
    );
    if (option) selectOption(option, 'map');
  };

  // Legend entries: one per cost group with at least one provider in the full set, with the
  // marker colour, the marker label, and the count.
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

  // Maps one cost group to the card list. A `reuse` search appends one sentence about what the
  // place does, after the accepted-items facts.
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

  // The list body is one element that both views render: the category note, the reuse
  // coverage, the legend, the cost groups, and `Show more`. Map view places it beside or below
  // the map.
  const listBody = (
    <div id="search-results-list" tabIndex={-1}>
      {/* A search with no `category` param lists every provider that matches the other params.
        The note asks the visitor to call each place to confirm it takes the item. */}
      {params.category === undefined && (
        <p className="acceptance-warning" role="note">
          <strong>No item category was given:</strong> these results are not filtered by what
          each place takes, so a place listed here may not take your item — not confirmed, call
          first before you go.
        </p>
      )}

      {/* A `reuse` search starts with the coverage list of reuse ways and the provider count for
        each way. */}
      {params.serviceType === 'reuse' && <ReuseCoverage options={options} />}

      {/* The legend entry for a cost group filters the map and the list to that group. Selecting
        the active entry again returns to `all`. */}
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
  // The switch shows whenever the fetch produced options, so a cost filter that empties the
  // list still leaves the switch in place. The list views below depend on `hasResults`.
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
          {/* The map comes first in the DOM, so the map precedes the list in Tab order. The grid
            `order` rule in `decision.css` places the list on the left. */}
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
          {/* The skip link comes first in Tab order. Enter moves scroll and focus to the results
            list. */}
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
