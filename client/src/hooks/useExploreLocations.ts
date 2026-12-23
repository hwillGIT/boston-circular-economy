/**
 * @fileoverview useExploreLocations.ts
 *
 * Think of this file as the brain of the Explore page. The map, the legend, and the list all
 * show the same places, so one spot has to decide which places those are. When a visitor picks
 * a filter in the legend, the list hears about it from here.
 */

import type { LocationId } from '../lib/types';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { getAllLocations, isServiceMissing, NO_PROVIDER_LIST } from '../lib/api';
import { requestIdOf } from '../lib/api/client';
import type { Location } from '../lib/types';
import { findNearestStation, getNearbyLines } from '../lib/mbta';

/** What we say when the places could not be loaded, with something the visitor can try. */
export const EXPLORE_PROVIDERS_ERROR =
  'We could not load the providers. Check your connection and try again.';

/**
 * Loads the places once, then narrows them down as the visitor searches and filters.
 *
 * It hands the page everything it needs: the places to show, the choices made so far, and the
 * actions behind each button.
 */
export function useExploreLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The number that goes with a problem. A visitor can mention it in feedback.
  const [errorRequestId, setErrorRequestId] = useState<string | null>(null);

  // What the visitor is looking for. Changing any of these three also lets go of the chosen
  // area.
  const [searchQuery, setSearchQuery] = useState('');
  const [activeActivity, setActiveActivity] = useState<string | null>(null);
  const [activeMBTA, setActiveMBTA] = useState('all');

  // The color picked in the legend, or `null` for all of them.
  const [activeCostKind, setActiveCostKind] = useState<string | null>(null);

  // The place that is open, the one under the mouse, and whether the activity form is showing.
  const [selectedId, setSelectedId] = useState<LocationId | null>(null);
  const [hoveredId, setHoveredId] = useState<LocationId | null>(null);
  const [showActivityForm, setShowActivityForm] = useState(false);

  // Where the map is now, whether to offer "Search this area", and the area that was searched.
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

  /**
   * Gets all places from the server and adds the nearest subway stop to each.
   *
   * The "try again" button calls this too, which is why it stands on its own.
   */
  const loadLocations = useCallback(() => {
    setLoading(true);
    setError(null);
    setErrorRequestId(null);
    getAllLocations()
      .then((locs) => {
        // Add the nearest subway stop, for places that have one within walking distance.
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
      // Say what happened in plain words, and keep the reference number if there is one.
      .catch((err: unknown) => {
        setError(isServiceMissing(err) ? NO_PROVIDER_LIST : EXPLORE_PROVIDERS_ERROR);
        setErrorRequestId(requestIdOf(err));
        setLoading(false);
      });
  }, []);

  /** Loads the places as soon as the page opens. */
  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  /**
   * The services a visitor can filter by, with the most common one first. We build the list
   * from the loaded places, so nobody can pick a filter that finds nothing.
   */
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

  /**
   * The places that are left after the area, the search text, the service, and the subway line
   * have been applied.
   */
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

  /**
   * How many of those are free, paid, or a mix. The legend shows these numbers.
   *
   * They are counted before the legend's own filter, so the visitor can see what the other
   * choices would bring.
   */
  const costKindCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const loc of baseFilteredLocations) {
      counts.set(loc.type, (counts.get(loc.type) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({ key, count }));
  }, [baseFilteredLocations]);

  /** The places on the screen, after the legend's filter as well. */
  const filteredLocations = useMemo(() => {
    if (!activeCostKind) return baseFilteredLocations;
    return baseFilteredLocations.filter((l) => l.type === activeCostKind);
  }, [baseFilteredLocations, activeCostKind]);

  /**
   * The place whose details are open. It is looked up among all places, so its details stay
   * open even when a new filter hides it from the list.
   */
  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedId) || null,
    [locations, selectedId],
  );

  /** Opens a place that was picked on the map. */
  const handleMarkerClick = useCallback((id: LocationId) => {
    setSelectedId(id);
  }, []);

  /** Opens a place that was picked in the list. */
  const handleCardClick = useCallback((loc: Location) => {
    setSelectedId(loc.id);
  }, []);

  /** Closes the details. */
  const handleCloseDetail = useCallback(() => {
    setSelectedId(null);
  }, []);

  /**
   * Notes where the map is now, and brings up the "Search this area" button. The list waits for
   * that button, because places that vanish while someone drags the map are confusing.
   */
  const handleMapMove = useCallback(
    (bounds: { north: number; south: number; east: number; west: number }) => {
      setMapBounds(bounds);
      setMapMoved(true);
    },
    [],
  );

  /** Narrows the places to the part of the map in view. */
  const handleSearchArea = useCallback(() => {
    if (mapBounds) {
      setBoundsFilter(mapBounds);
      setMapMoved(false);
    }
  }, [mapBounds]);

  /** Undoes every filter at once. */
  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setActiveActivity(null);
    setActiveMBTA('all');
    setActiveCostKind(null);
    setBoundsFilter(null);
    setMapMoved(false);
  }, []);

  /**
   * Forgets the chosen area when the visitor searches for something else. They would otherwise
   * search in a corner of the map they had long left.
   */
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
