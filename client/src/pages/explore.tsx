/**
 * Renders the Explore page at `/explore`: a provider map with a filterable list.
 *
 * The hook `useExploreLocations` loads the providers and owns the filters, the selection, and the
 * map-move state. The page connects that state to the map, the legend, the detail panel, the
 * sidebar list, and the activity log form.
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

/** Registers the route for `/explore`. Its component is {@link ExplorePage}. */
export const Route = createFileRoute('/explore')({
  component: ExplorePage,
});

/**
 * Renders the map, the legend, the detail panel, the sidebar list, and the activity log form.
 *
 * @remarks
 * 1. The page calls `useExploreLocations()` and keeps its result as `hook`.
 * 2. The map receives `hook.filteredLocations`, one marker for each location, with the service
 *    text from `serviceText`.
 * 3. The legend lists the cost kinds `community`, `professional`, `mixed`, `unknown`, and `bcyf`
 *    in that order. An entry appears when `hook.costKindCounts` has a count for it.
 * 4. A marker pick or a card pick sets `hook.selectedId`. An effect then focuses the matching
 *    card.
 * 5. The detail panel shows for `hook.selectedLocation`. Its log button opens the activity form,
 *    and a saved activity closes the form and the panel.
 */
function ExplorePage() {
  const navigate = useNavigate();
  const hook = useExploreLocations();

  // A selection moves focus to the matching list card. The selector includes the class
  // `location-card` because the marker button carries the same `data-location-id`, and the map
  // comes first in the DOM.
  useEffect(() => {
    if (hook.selectedId === null) return;
    document
      .querySelector<HTMLElement>(`.location-card[data-location-id="${hook.selectedId}"]`)
      ?.focus({ preventScroll: false });
  }, [hook.selectedId]);

  // A cluster at the maximum zoom is fully expanded, so activation selects the first location of
  // the cluster. The selection opens its detail, and the effect above focuses its card.
  const handleClusterFocusFirst = useCallback(
    (locationIds: LocationId[]) => {
      const firstId = locationIds[0];
      if (firstId !== undefined) hook.handleMarkerClick(firstId);
    },
    // `handleMarkerClick` is a stable `useCallback` in the hook. The hook object is rebuilt on
    // each render, so the dependency list holds the callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hook.handleMarkerClick],
  );

  // A server without the route gives the same answer to a second call, so that failure has no retry.
  const retry = hook.error === NO_PROVIDER_LIST ? undefined : hook.retry;

  return (
    <div className="explore-page">
      {/* The skip link focuses the map container, `#explore-map .map-view-container`. */}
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

      {/* Map area: the map, its search-this-area button, the legend, and the detail panel. */}
      {/* The map is first in the DOM, so the map precedes the sidebar list in Tab order. The flex
        `order` rule in `Explore.css` keeps the sidebar on the left. */}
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
          // A provider fetch failure shows as text in the map area, with the request id and a retry.
          providersError={hook.error}
          providersRequestId={hook.errorRequestId}
          onRetryProviders={retry}
          // After the fetch finishes, a query that matches no location shows as text in the map
          // area. During loading the map shows its loading state.
          noResults={!hook.loading && !hook.error && hook.filteredLocations.length === 0}
        />

        {/* The legend lists the cost kinds in a fixed order with the count of each. Selecting an
          entry filters the map and the list to that kind through `hook.setActiveCostKind`. */}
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

        {/* The detail panel renders while `hook.selectedLocation` is set. Its log button opens the
          activity log form below. */}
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

      {/* The activity log form renders when `hook.showActivityForm` is set, outside the map
        container and its stacking context. */}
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
