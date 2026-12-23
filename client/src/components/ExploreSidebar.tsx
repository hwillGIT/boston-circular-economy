/**
 * @fileoverview ExploreSidebar.tsx
 *
 * The left side of the Explore page: the search box, the filters, and the list of places. All
 * choices are kept in `useExploreLocations.ts`. This file only shows them and passes on what
 * the visitor does.
 */

import type { LocationId } from '../lib/types';
import { useNavigate } from '@tanstack/react-router';
import CategoryChip from './CategoryChip';
import LocationCard from './LocationCard';
import { MBTA_LINES } from '../lib/types';
import type { Location } from '../lib/types';
import '../styles/forms.css';

/** What the sidebar needs. Most of it comes straight from `useExploreLocations`. */
interface ExploreSidebarProps {
  /** Takes the visitor to another page. */
  navigate: ReturnType<typeof useNavigate>;
  /** How many places there are in total. */
  locationsLength: number;
  /** The places to list right now. */
  filteredLocations: Location[];
  /** What the visitor typed in the search box. */
  searchQuery: string;
  /** Runs with every letter they type. */
  setSearchQuery: (query: string) => void;
  /** The service they filter by, if any. */
  activeActivity: string | null;
  /** Runs when they pick a service or let go of it. */
  setActiveActivity: (activity: string | null) => void;
  /** The subway line they filter by. `all` means every line. */
  activeMBTA: string;
  /** Runs when they pick a line. */
  setActiveMBTA: (mbta: string) => void;
  /** Runs when they want to start over. */
  onClearFilters: () => void;
  /** The services they can filter by, each with the number of places. */
  activityFilters: { key: string; count: number }[];
  /** Whether the places are still on their way. */
  loading: boolean;
  /** What went wrong while loading, if anything did. */
  error: string | null;
  /**
   * A number that goes with the problem. A visitor can mention it in feedback, and we can look
   * it up.
   */
  errorRequestId?: string | null;
  /** Runs when the visitor presses "Try again". */
  onRetry?: () => void;
  /** The place the mouse is over, so the map can show it too. */
  hoveredId: LocationId | null;
  /** Runs when the mouse moves over a place or away from it. */
  setHoveredId: (id: LocationId | null) => void;
  /** The place whose details are open. */
  selectedId: LocationId | null;
  /** Runs when the visitor picks a place. */
  handleCardClick: (loc: Location) => void;
}

/** Turns `repair_paid` into "Repair Paid". */
const formatActivity = (a: string) => a.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Draws the sidebar. It also covers the moments when places are loading, could not be loaded,
 * or do not match.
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

        {/* The search box. The list changes with every letter. */}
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

        {/* The filters for services. Pressing the active one again turns it off, and so
            does "All". */}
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

        {/* The menu for subway lines. */}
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

      {/* One of these shows: loading, a problem, nothing found, or the places. */}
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
              <p className="sidebar-empty-sub">Reference code: {errorRequestId}</p>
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
