/**
 * Renders the Explore sidebar: the back button, the location count, the search box, the filters
 * and the location list.
 *
 * The parent owns every value. The sidebar receives the filtered list and the filter state, and
 * reports each change through the setter props.
 */
import type { LocationId } from '../lib/types';
import { useNavigate } from '@tanstack/react-router';
import CategoryChip from './CategoryChip';
import LocationCard from './LocationCard';
import { MBTA_LINES } from '../lib/types';
import type { Location } from '../lib/types';
import '../styles/forms.css';

interface ExploreSidebarProps {
  /** Navigates through the router. The Back button calls it with `{ to: '/' }`. */
  navigate: ReturnType<typeof useNavigate>;
  /** Counts the locations on the `All` chip. */
  locationsLength: number;
  /** Lists the locations, in this order. Their count shows beside the title. */
  filteredLocations: Location[];
  /** Fills the search box. */
  searchQuery: string;
  /** Receives the box text on each change. */
  setSearchQuery: (query: string) => void;
  /** Holds the active activity filter, or `null` for all activities. */
  activeActivity: string | null;
  /** Receives an activity key, or `null` to clear the activity filter. */
  setActiveActivity: (activity: string | null) => void;
  /** Holds the `key` of the selected Massachusetts Bay Transportation Authority (MBTA) line. `all`
   * selects every line. */
  activeMBTA: string;
  /** Receives the `key` of the line picked in the select. */
  setActiveMBTA: (mbta: string) => void;
  /** Fires on the `Clear all filters` button of the empty list. */
  onClearFilters: () => void;
  /** Lists the activity chips in display order. The sidebar renders the first 8 after the `All` chip. */
  activityFilters: { key: string; count: number }[];
  /** `true` selects the loading state, which takes precedence over the error and empty states. */
  loading: boolean;
  /** Holds the text of the load failure. A non-null value selects the error state. */
  error: string | null;
  /** Holds the request id of the failed load, when the server gave one. It shows under the error
   * as `Reference`. */
  errorRequestId?: string | null;
  /** Fires on the `Try again` button, which renders in the error state when this prop is set. */
  onRetry?: () => void;
  /** Holds the id of the hovered card, or `null`. */
  hoveredId: LocationId | null;
  /** Receives a card id when the pointer enters a card, and `null` when it leaves. */
  setHoveredId: (id: LocationId | null) => void;
  /** Holds the id of the selected card, or `null`. */
  selectedId: LocationId | null;
  /** Receives the location of a card that was activated. */
  handleCardClick: (loc: Location) => void;
}

/** Turns an activity key into display text: underscores become spaces and each word is capitalized. */
const formatActivity = (a: string) => a.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Renders the sidebar.
 *
 * @remarks
 * The list area shows one of four states, checked in this order:
 * 1. `loading`: six placeholder cards.
 * 2. `error`: the message `Could not load locations`, the error text, the optional reference and
 *    the optional `Try again` button.
 * 3. An empty `filteredLocations`: the message `No locations match your filters in this area` and
 *    the `Clear all filters` button, which fires `onClearFilters`.
 * 4. A `LocationCard` for each entry of `filteredLocations`.
 */
export default function ExploreSidebar({
  navigate,
  locationsLength,
  filteredLocations,
  searchQuery,
  setSearchQuery,
  activeActivity,
  setActiveActivity,
  activeMBTA,
  setActiveMBTA,
  onClearFilters,
  activityFilters,
  loading,
  error,
  errorRequestId,
  onRetry,
  hoveredId,
  setHoveredId,
  selectedId,
  handleCardClick,
}: ExploreSidebarProps) {
  return (
    <aside className="explore-sidebar">
      <div className="sidebar-header">
        <div className="sidebar-top-row">
          <button className="sidebar-back btn btn--secondary" onClick={() => navigate({ to: '/' })}>
            ← Back
          </button>
        </div>

        <div className="sidebar-title sh sh--sm">
          <h2 className="sh-title">Locations</h2>
          <span className="sidebar-count">{filteredLocations.length}</span>
        </div>

        {/* The search box reports each keystroke to `setSearchQuery`. */}
        <div className="sidebar-search">
          <span className="sidebar-search-icon">SEARCH</span>
          <input
            className="sidebar-search-input txt-f"
            type="text"
            placeholder="Search locations, activities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* `All` clears the activity filter. A second click on the active activity chip clears it too. */}
        <div className="sidebar-filters">
          <CategoryChip
            label="All"
            active={activeActivity === null}
            onClick={() => setActiveActivity(null)}
            count={locationsLength}
          />
          {activityFilters.slice(0, 8).map((f) => (
            <CategoryChip
              key={f.key}
              label={formatActivity(f.key)}
              active={activeActivity === f.key}
              onClick={() => setActiveActivity(activeActivity === f.key ? null : f.key)}
              count={f.count}
            />
          ))}
        </div>

        {/* One option for each line of `MBTA_LINES`. */}
        <select
          aria-label="MBTA line"
          className="sidebar-search-input sel-f"
          style={{ paddingLeft: '14px', marginTop: '8px' }}
          value={activeMBTA}
          onChange={(e) => setActiveMBTA(e.target.value)}
        >
          {MBTA_LINES.map((line) => (
            <option key={line.key} value={line.key}>
              {line.label}
            </option>
          ))}
        </select>
      </div>

      {/* The loading, error and empty states each replace the card list, in that order of precedence. */}
      <div className="sidebar-list">
        {loading ? (
          <div
            className="sidebar-loading"
            style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}
          >
            {[...Array(6)].map((_, i) => (
              <div key={i} className="skeleton-card">
                <div className="skeleton-line title"></div>
                <div className="skeleton-line address"></div>
                <div className="skeleton-line tags"></div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="sidebar-empty">
            <div className="sidebar-empty-icon">NONE</div>
            <p className="sidebar-empty-text">Could not load locations</p>
            <p className="sidebar-empty-sub">{error}</p>
            {errorRequestId && (
              <p className="sidebar-empty-sub">Reference: {errorRequestId}</p>
            )}
            {onRetry && (
              <button
                className="clear-filters-btn"
                onClick={onRetry}
                style={{
                  marginTop: '16px',
                  padding: '8px 16px',
                  background: 'var(--color-primary)',
                  color: 'var(--text-inverse)',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Try again
              </button>
            )}
          </div>
        ) : filteredLocations.length === 0 ? (
          <div className="sidebar-empty">
            <div className="sidebar-empty-icon" style={{ fontSize: '4rem' }}>
              MAP
            </div>
            <p className="sidebar-empty-text">No locations match your filters in this area</p>
            <p className="sidebar-empty-sub">Try broadening your search</p>
            <button
              className="clear-filters-btn"
              onClick={onClearFilters}
              style={{
                marginTop: '16px',
                padding: '8px 16px',
                background: 'var(--color-primary)',
                color: 'var(--text-inverse)',
                borderRadius: 'var(--radius-md)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Clear all filters
            </button>
          </div>
        ) : (
          filteredLocations.map((loc) => (
            <LocationCard
              key={loc.id}
              location={loc}
              onClick={() => handleCardClick(loc)}
              onMouseEnter={() => setHoveredId(loc.id)}
              onMouseLeave={() => setHoveredId(null)}
              isHovered={hoveredId === loc.id}
              isSelected={selectedId === loc.id}
            />
          ))
        )}
      </div>
    </aside>
  );
}
