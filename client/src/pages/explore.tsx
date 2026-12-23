/**
 * @fileoverview explore.tsx
 *
 * The page for looking around without answering questions: every place on a map, with a list
 * beside it.
 */

import type { LocationId } from '../lib/types';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect } from 'react';
import { MARKER_COLORS, MARKER_LABELS, serviceText } from '../lib/types';
import MapView from '../components/MapView';
import MapLegend from '../components/MapLegend';
import LocationDetail from '../components/LocationDetail';
import ActivityLogForm from '../components/ActivityLogForm';
import ExploreSidebar from '../components/ExploreSidebar';
import { useExploreLocations } from '../hooks/useExploreLocations';
import { NO_PROVIDER_LIST } from '../lib/api';
import '../styles/forms.css';
import './Explore.css';

/** Puts this page at `/explore`. */
export const Route = createFileRoute('/explore')({
  component: ExplorePage,
});

/**
 * Puts the map, the list, the legend, and the details next to each other. All choices are kept
 * in `useExploreLocations.ts`.
 */
function ExplorePage() {
  const navigate = useNavigate();
  const hook = useExploreLocations();

  /**
   * Moves the keyboard to a place in the list when it was picked on the map. Someone who cannot
   * see the map ends up right where the details are.
   */
  useEffect(() => {
    if (hook.selectedId === null) return;
    document
      .querySelector<HTMLElement>(`.location-card[data-location-id="${hook.selectedId}"]`)
      ?.focus({ preventScroll: false });
  }, [hook.selectedId]);

  /** Opens the first place of a group that the map cannot spread out any further. */
  const handleClusterFocusFirst = useCallback(
    (locationIds: LocationId[]) => {
      const firstId = locationIds[0];
      if (firstId !== undefined) hook.handleMarkerClick(firstId);
    },
    // `hook` is a new object each time the page redraws, and this function in it stays the
    // same. Listing only the function avoids needless work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hook.handleMarkerClick],
  );

  // When the server has no list of places at all, trying again would not help.
  const retry = hook.error === NO_PROVIDER_LIST ? undefined : hook.retry;

  return (
    <div className="explore-page">
      {/* Lets people with a keyboard skip straight to the map. */}
      <a
        className="skip-to-map-link"
        href="#explore-map"
        onClick={(event) => {
          event.preventDefault();
          const container = document.querySelector(
            '#explore-map .map-view-container',
          ) as HTMLElement | null;
          container?.focus();
        }}
      >
        Skip to map
      </a>

      {/* The map with everything that lies on top of it. */}
      {/* The map comes first for the Tab key and for screen readers. The stylesheet puts
          the list on the left for the eye. */}
      <div className="explore-map" id="explore-map">
        {hook.mapMoved && (
            <button className="search-area-btn btn" onClick={hook.handleSearchArea}>
            Search this area
          </button>
        )}
        <MapView
          locations={hook.filteredLocations.map((loc) => ({
            id: loc.id,
            lat: loc.lat,
            lng: loc.lng,
            type: loc.type,
            name: loc.name,
            service: serviceText(loc.activities, loc.type),
            address: loc.address,
          }))}
          onMarkerClick={hook.handleMarkerClick}
          onClusterFocusFirst={handleClusterFocusFirst}
          onMapMove={hook.handleMapMove}
          selectedLocationId={hook.selectedId}
          hoveredLocationId={hook.hoveredId}
          className="explore-map-container"
          mapLabel="Map of providers. The list beside the map has the same providers in text."
          // Problems with loading the places are told here, in words.
          providersError={hook.error}
          providersRequestId={hook.errorRequestId}
          onRetryProviders={retry}
          // "Nothing found" may only show once loading is done.
          noResults={!hook.loading && !hook.error && hook.filteredLocations.length === 0}
        />

        {/* The legend. Its numbers come from the places before the legend's own filter. */}
        <MapLegend
          categories={['community', 'professional', 'mixed', 'unknown', 'bcyf']
            .map((key) => {
              const found = hook.costKindCounts.find((entry) => entry.key === key);
              if (!found) return null;
              return {
                key,
                color: MARKER_COLORS[key] ?? MARKER_COLORS.default,
                label: MARKER_LABELS[key] ?? key,
                count: found.count,
              };
            })
            .filter((entry): entry is NonNullable<typeof entry> => entry !== null)}
          activeKey={hook.activeCostKind}
          onSelect={hook.setActiveCostKind}
        />

        {/* The details of the chosen place. */}
        {hook.selectedLocation && (
          <div className={`explore-detail-overlay ${hook.selectedLocation ? 'open' : ''}`}>
            <LocationDetail
              location={hook.selectedLocation}
              onClose={hook.handleCloseDetail}
              onLogActivity={() => hook.setShowActivityForm(true)}
            />
          </div>
        )}
      </div>

      <ExploreSidebar
        navigate={navigate}
        locationsLength={hook.locations.length}
        filteredLocations={hook.filteredLocations}
        searchQuery={hook.searchQuery}
        setSearchQuery={hook.setSearchQuery}
        activeActivity={hook.activeActivity}
        setActiveActivity={hook.setActiveActivity}
        activeMBTA={hook.activeMBTA}
        setActiveMBTA={hook.setActiveMBTA}
        onClearFilters={hook.clearFilters}
        activityFilters={hook.activityFilters}
        loading={hook.loading}
        error={hook.error}
        errorRequestId={hook.errorRequestId}
        onRetry={retry}
        hoveredId={hook.hoveredId}
        setHoveredId={hook.setHoveredId}
        selectedId={hook.selectedId}
        handleCardClick={hook.handleCardClick}
      />

      {/* The form sits outside the map, so nothing on the map can cover it. */}
      {hook.showActivityForm && (
        <ActivityLogForm
          location={hook.selectedLocation}
          onClose={() => hook.setShowActivityForm(false)}
          onSuccess={() => {
            hook.setShowActivityForm(false);
            hook.handleCloseDetail();
          }}
        />
      )}
    </div>
  );
}
