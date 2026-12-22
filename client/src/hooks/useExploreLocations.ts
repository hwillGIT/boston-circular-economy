/**
 * Owns the Explore page state: the provider load, the filters, the selection, and the map-move state.
 *
 * One hook owns the state, so the map, the legend, the sidebar list, and the detail panel read the
 * same filtered set.
 */
import { useState, useEffect, useMemo, useCallback } from 'react';
import { getAllLocations, isServiceMissing } from '../lib/api';
import { requestIdOf } from '../lib/api/client';
import type { Location } from '../lib/types';
import { findNearestStation, getNearbyLines } from '../lib/mbta';

/**
 * Tells the visitor that the provider load failed, in the sidebar list and the map area.
 * It names the action that a visitor can take: check the connection and try again.
 */
export const EXPLORE_PROVIDERS_ERROR =
  'We could not load the providers. Check your connection and try again.';

/** Tells the visitor that the server has no provider list. */
export const EXPLORE_SERVICE_MISSING = 'This server does not give a provider list yet.';

/**
 * Loads the providers and owns the Explore filters, the selection, and the map-move state.
 *
 * @remarks
 * The hook runs in this order:
 *
 * 1. State. Each `useState` call below starts at the default that `@returns` lists.
 * 2. Load. `loadLocations` sets `loading`, clears `error` and `errorRequestId`, and awaits
 *    `getAllLocations()`. The first render runs it from an effect, and `retry` runs it again.
 * 3. Enrich. A provider with a station within 800 m gains `mbta_line`, `mbta_station`, and
 *    `walk_minutes` from `findNearestStation`. Any other provider passes through unchanged.
 * 4. Failure. A rejection sets `error` to `EXPLORE_SERVICE_MISSING` when `isServiceMissing`
 *    accepts it, else to `EXPLORE_PROVIDERS_ERROR`. It sets `errorRequestId` to the
 *    request id of an `ApiError`, else `null`. The rows of an earlier load stay in `locations`.
 * 5. Filter. `filteredLocations` applies the map bounds, the search text, the activity, the
 *    Massachusetts Bay Transportation Authority (MBTA) line, and the cost kind, in that order.
 * 6. Count. `costKindCounts` counts the set before the cost-kind filter, so each legend entry
 *    counts the providers that its pick would show.
 * 7. Map. `handleMapMove` stores the bounds, and `handleSearchArea` turns the stored bounds into the
 *    bounds filter.
 *
 * Two loads at once each set their state when their own promise settles, so the load that settles
 * last supplies `locations`.
 *
 * @returns An object with these fields:
 * - Load: `locations`, the loaded rows, starting `[]`. `loading`, starting `true`. `error` and
 *   `errorRequestId`, starting `null`. `retry`, the `loadLocations` callback.
 * - Filters, each with its setter: `searchQuery` (`''`), `activeActivity` (`null`), `activeMBTA`
 *   (`'all'`), and `activeCostKind` (`null`).
 * - Derived: `activityFilters` and `costKindCounts` are lists of `{ key, count }`, largest count
 *   first. Equal counts keep the order of first appearance. `filteredLocations` is the set of step 5.
 * - Selection, each with its setter: `selectedId` (`null`), `hoveredId` (`null`), and
 *   `showActivityForm` (`false`). `selectedLocation` is the row of `locations` with `selectedId`,
 *   or `null`. A filter that hides the row leaves it selected.
 * - Handlers: `handleMarkerClick(id)` and `handleCardClick(location)` select a row.
 *   `handleCloseDetail()` clears the selection.
 * - Map: `mapMoved` (`false`), `handleMapMove(bounds)`, and `handleSearchArea()`.
 * - Reset: `clearFilters()` sets each filter to its default, drops the bounds filter, and sets
 *   `mapMoved` to `false`.
 *
 * @example
 * // getAllLocations resolves three rows: id 1 at the Park Street coordinates (42.3564, -71.0624),
 * // id 2 at the Oak Grove coordinates, and id 3 at Worcester. Row 1 is `Park Tailor`, a
 * // `community` row with the activities `repair` and `resale_buy`.
 * const hook = useExploreLocations();
 * // After the load: hook.loading is false, and hook.locations[0] has mbta_line 'red',
 * // mbta_station 'Park Street' and walk_minutes 0. hook.locations[2] has no mbta fields.
 * hook.setSearchQuery('tailor'); // hook.filteredLocations ids: [1]
 * hook.setSearchQuery('tailor '); // ids: [] because the text is lowercased and not trimmed
 * hook.setSearchQuery('r');
 * hook.setActiveCostKind('professional');
 * // hook.costKindCounts: [{ key: 'community', count: 2 }, { key: 'professional', count: 1 }]
 * // hook.filteredLocations ids: [2]
 * // A rejection with ApiError(500, 'X', 'boom', 'req-9') gives hook.error equal to
 * // EXPLORE_PROVIDERS_ERROR and hook.errorRequestId equal to 'req-9'.
 */
export function useExploreLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The request id of the failed load. The error view shows it as a reference that a visitor can
  // quote in feedback.
  const [errorRequestId, setErrorRequestId] = useState<string | null>(null);

  // The search text, the activity, and the MBTA line feed step 5. Each pick narrows the set, and
  // the bounds filter resets with them.
  const [searchQuery, setSearchQuery] = useState('');
  const [activeActivity, setActiveActivity] = useState<string | null>(null);
  const [activeMBTA, setActiveMBTA] = useState('all');

  // The legend pick: the marker kind that the map and the list show, or null for all kinds.
  // The pick stays across the other filters, and the legend counts describe the current set. A
  // count of 0 therefore explains an empty list.
  const [activeCostKind, setActiveCostKind] = useState<string | null>(null);

  // The selected row feeds the detail panel, the hovered row feeds the marker highlight, and the
  // flag opens the activity log form.
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [showActivityForm, setShowActivityForm] = useState(false);

  // The map reports its bounds on each move. `mapBounds` holds the latest report, `mapMoved` shows
  // the search-this-area button, and `boundsFilter` holds the bounds that step 5 applies.
  const [mapMoved, setMapMoved] = useState(false);
  const [mapBounds, setMapBounds] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
  } | null>(null);
  const [boundsFilter, setBoundsFilter] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
  } | null>(null);

  // Step 2: the load is a callback, so `retry` can run it again from the failure view in the
  // sidebar or in the map area.
  const loadLocations = useCallback(() => {
    setLoading(true);
    setError(null);
    setErrorRequestId(null);
    getAllLocations()
      .then((locs) => {
        // Step 3: the nearest station of each row, when one lies within the radius.
        const enriched = locs.map((loc) => {
          const nearest = findNearestStation(loc.lat, loc.lng);
          if (nearest) {
            return {
              ...loc,
              mbta_line: nearest.line,
              mbta_station: nearest.name,
              walk_minutes: nearest.walkMinutes,
            };
          }
          return loc;
        });
        setLocations(enriched);
        setLoading(false);
      })
      // Step 4: the failure view shows the fixed message, and the request id when the error has one.
      .catch((err: unknown) => {
        setError(isServiceMissing(err) ? EXPLORE_SERVICE_MISSING : EXPLORE_PROVIDERS_ERROR);
        setErrorRequestId(requestIdOf(err));
        setLoading(false);
      });
  }, []);

  // The first render starts the load.
  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  // The activity filters: each distinct activity of the loaded rows with its row count, largest
  // count first.
  const activityFilters = useMemo(() => {
    const activities = new Map<string, number>();
    for (const loc of locations) {
      if (loc.activities) {
        for (const a of loc.activities) {
          activities.set(a, (activities.get(a) || 0) + 1);
        }
      }
    }
    return Array.from(activities.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({ key, count }));
  }, [locations]);

  // Step 5: the bounds, search, activity, and MBTA filters. The bounds keep a row on an edge.
  // The search text is lowercased and not trimmed, and it matches the name, the address, or any
  // activity as a substring. The MBTA filter keeps a row whose `getNearbyLines` result holds the
  // line.
  const baseFilteredLocations = useMemo(() => {
    let result = locations;

    if (boundsFilter) {
      result = result.filter(
        (l) =>
          l.lat <= boundsFilter.north &&
          l.lat >= boundsFilter.south &&
          l.lng <= boundsFilter.east &&
          l.lng >= boundsFilter.west,
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (l) =>
          l.name?.toLowerCase().includes(q) ||
          l.address?.toLowerCase().includes(q) ||
          l.activities?.some((a) => a.toLowerCase().includes(q)),
      );
    }

    if (activeActivity) {
      result = result.filter((l) => l.activities?.includes(activeActivity));
    }

    if (activeMBTA !== 'all') {
      result = result.filter((l) => {
        const lines = getNearbyLines(l.lat, l.lng);
        return lines.includes(activeMBTA);
      });
    }

    return result;
  }, [locations, searchQuery, activeActivity, activeMBTA, boundsFilter]);

  // Step 6: the providers of each cost kind in the set from step 5, before the legend pick. Only
  // kinds present in the set are listed.
  const costKindCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const loc of baseFilteredLocations) {
      counts.set(loc.type, (counts.get(loc.type) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({ key, count }));
  }, [baseFilteredLocations]);

  // Step 5, last filter: the legend pick narrows the set to one cost kind.
  const filteredLocations = useMemo(() => {
    if (!activeCostKind) return baseFilteredLocations;
    return baseFilteredLocations.filter((l) => l.type === activeCostKind);
  }, [baseFilteredLocations, activeCostKind]);

  // The selection reads from all loaded rows, so a row that a filter hides stays selected.
  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedId) || null,
    [locations, selectedId],
  );

  const handleMarkerClick = useCallback((id: number) => {
    setSelectedId(id);
  }, []);

  const handleCardClick = useCallback((loc: Location) => {
    setSelectedId(loc.id);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedId(null);
  }, []);

  // Step 7: each map move stores the new bounds and shows the search-this-area button.
  const handleMapMove = useCallback(
    (bounds: { north: number; south: number; east: number; west: number }) => {
      setMapBounds(bounds);
      setMapMoved(true);
    },
    [],
  );

  // Step 7: the button turns the stored bounds into the bounds filter and hides itself. Without
  // stored bounds the call changes nothing.
  const handleSearchArea = useCallback(() => {
    if (mapBounds) {
      setBoundsFilter(mapBounds);
      setMapMoved(false);
    }
  }, [mapBounds]);

  // Resets each filter at once. After an empty area search, the search text, activity, and MBTA line
  // can already hold their defaults, so the effect below would leave the bounds filter in place.
  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setActiveActivity(null);
    setActiveMBTA('all');
    setActiveCostKind(null);
    setBoundsFilter(null);
    setMapMoved(false);
  }, []);

  // A change of search text, activity, or MBTA line starts a new search, so the bounds filter and
  // the button clear. The legend pick leaves the bounds filter in place.
  useEffect(() => {
    setBoundsFilter(null);
    setMapMoved(false);
  }, [searchQuery, activeActivity, activeMBTA]);

  return {
    locations,
    loading,
    error,
    errorRequestId,
    retry: loadLocations,
    searchQuery,
    setSearchQuery,
    activeActivity,
    setActiveActivity,
    activeMBTA,
    setActiveMBTA,
    clearFilters,
    activeCostKind,
    setActiveCostKind,
    costKindCounts,
    selectedId,
    setSelectedId,
    hoveredId,
    setHoveredId,
    showActivityForm,
    setShowActivityForm,
    mapMoved,
    handleSearchArea,
    activityFilters,
    filteredLocations,
    selectedLocation,
    handleMarkerClick,
    handleCardClick,
    handleCloseDetail,
    handleMapMove,
  };
}
