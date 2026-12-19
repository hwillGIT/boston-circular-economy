/**
 * Renders the map legend: a collapsible list of colour categories, each a filter button.
 *
 * Each category pairs a colour dot with a label and an optional count. The parent owns the filter
 * state: it passes `activeKey` and receives the picked key through `onSelect`.
 */
import { useState } from 'react';
import './MapLegend.css';

/** Describes one legend entry. */
interface LegendCategory {
  /** Identifies the entry. `onSelect` receives it, and `activeKey` matches it. */
  key: string;
  /** Sets the CSS `background` value of the dot: a solid colour, or a gradient for a category of two colours. */
  color: string;
  /** Labels the entry, and joins the accessible name of the button. */
  label: string;
  /** Follows the label when it is defined, so a count of 0 appears. */
  count?: number;
}

interface MapLegendProps {
  /** Lists the entries, rendered in array order. */
  categories: LegendCategory[];
  /** Holds the key that currently filters the map and the list, or `null` for all providers. Defaults to `null`. */
  activeKey?: string | null;
  /** Receives the picked key, or `null` when the filter clears. */
  onSelect?: (key: string | null) => void;
  /** Adds the `map-legend--in-flow` class. The stylesheet sets `position: static` and full width, so the legend sits in the page flow. Defaults to `false`. */
  inFlow?: boolean;
}

/**
 * Renders the legend, expanded at first.
 *
 * @remarks
 * 1. A click on the header, which holds the title and the toggle button, flips the collapsed
 *    state. Collapsed, only the header renders.
 * 2. Each category button reports its key to `onSelect`. A click on the entry that equals
 *    `activeKey` reports `null` instead, which clears the filter.
 * 3. The `Show all providers` button renders while `activeKey` is not `null`, and reports `null`.
 */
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
