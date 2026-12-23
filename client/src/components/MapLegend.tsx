/**
 * @fileoverview MapLegend.tsx
 *
 * Explains the colors on the map. Pressing a color shows only those places.
 */

import { useState } from 'react';
import './MapLegend.css';

/** One line of the legend. */
interface LegendCategory {
  /** Its short name in the code. */
  key: string;
  /** The color on the map. */
  color: string;
  /** What the color means. */
  label: string;
  /** How many places have that color. */
  count?: number;
}

/** What the legend needs. */
interface MapLegendProps {
  /** Its lines, in order. */
  categories: LegendCategory[];
  /** The color the visitor filters by, if any. */
  activeKey?: string | null;
  /** Runs when a color is pressed. Pressing it again lets go of it. */
  onSelect?: (key: string | null) => void;
  /**
   * Whether the legend sits above the map instead of on top of it. On a phone it would cover
   * too much.
   */
  inFlow?: boolean;
}

/** Draws the legend. It can be folded away. */
export default function MapLegend({ categories, activeKey = null, onSelect, inFlow = false }: MapLegendProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div className={`map-legend${isCollapsed ? ' collapsed' : ''}${inFlow ? ' map-legend--in-flow' : ''}`}>
      <div className="map-legend-header" onClick={() => setIsCollapsed(!isCollapsed)}>
        <h3 className="map-legend-title">Legend</h3>
        <button
          className="map-legend-toggle"
          aria-label={isCollapsed ? 'Expand legend' : 'Collapse legend'}
        >
          {isCollapsed ? '+' : '−'}
        </button>
      </div>

      {!isCollapsed && (
        <div className="map-legend-content">
          {categories.map((cat) => {
            const isActive = activeKey === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                className={`map-legend-item ${isActive ? 'is-active' : ''}`}
                aria-pressed={isActive}
                aria-label={
                  isActive
                    ? `Showing only ${cat.label} providers — select to show all providers`
                    : `Show only ${cat.label} providers`
                }
                onClick={() => onSelect?.(isActive ? null : cat.key)}
              >
                <span
                  className="map-legend-color"
                  style={{ background: cat.color }}
                  aria-hidden="true"
                />
                <span className="map-legend-label">{cat.label}</span>
                {cat.count !== undefined && <span className="map-legend-count">{cat.count}</span>}
              </button>
            );
          })}
          {activeKey !== null && (
            <button
              type="button"
              className="map-legend-show-all"
              onClick={() => onSelect?.(null)}
            >
              Show all providers
            </button>
          )}
        </div>
      )}
    </div>
  );
}
