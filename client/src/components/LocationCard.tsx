/**
 * Renders the result card for one provider location: name, cost badge, open state, address,
 * activity tags and cost or transit details.
 *
 * The cost badge uses the legend words of `MARKER_LABELS`, so the card, the legend and the map
 * markers name each cost kind in one way.
 */
import React from 'react';
import type { Location } from '../lib/types';
import { MARKER_LABELS } from '../lib/types';
import './LocationCard.css';

export interface LocationCardProps {
  /** Supplies the provider to show. */
  location: Location;
  /** Fires on a click, and on the Enter key or the Space key while the card has focus. */
  onClick: () => void;
  /** Fires when the pointer enters the card. */
  onMouseEnter?: () => void;
  /** Fires when the pointer leaves the card. */
  onMouseLeave?: () => void;
  /** Adds the `is-hovered` class when `true`. Defaults to `false`. */
  isHovered?: boolean;
  /** Adds the `is-selected` class when `true`. Defaults to `false`. */
  isSelected?: boolean;
}

/**
 * Renders the card as a focusable element with `role="button"` and `data-location-id` set to
 * `location.id`.
 *
 * @remarks
 * The render runs these steps:
 * 1. It reads `hours` from `location.hours`, or from `opening_hours` when `hours` is empty.
 * 2. With `hours` set, it looks for today's entry. Entries are separated by `; `. Today's entry
 *    starts with the long English weekday name of the local date. An entry that contains
 *    `Closed` gives the state `Closed`. Any other entry gives `Open`.
 * 3. With `hours` set and no entry for today, the badge reads `Hours available`. Without
 *    `hours`, the hours block is absent.
 * 4. The type badge shows `BCYF Center` for source `bcyf`. Any other source shows the
 *    `MARKER_LABELS` word of `location.type`, or `Cost to confirm` for a type outside that table.
 * 5. Each activity becomes a tag with underscores replaced by spaces and each word capitalized.
 * 6. The footer repeats the type badge text and adds `cost_tier` when present. It adds the walking
 *    time to the nearest Massachusetts Bay Transportation Authority (MBTA) station when
 *    `walk_minutes` and `mbta_station` are both truthy.
 */
const LocationCard: React.FC<LocationCardProps> = ({
  location,
  onClick,
  onMouseEnter,
  onMouseLeave,
  isHovered = false,
  isSelected = false,
}) => {
  // Steps 1 to 3: the open state is `true`, `false` or `null` for no entry today.
  let isOpen = null;
  const hours = location.hours || (location as any).opening_hours;
  if (hours) {
    const todayStr = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    const todayHours = hours.split('; ').find((d: string) => d.startsWith(todayStr));
    if (todayHours) {
      if (todayHours.includes('Closed')) {
        isOpen = false;
      } else {
        isOpen = true;
      }
    }
  }

  return (
    <div
      className={`location-card ${isHovered ? 'is-hovered' : ''} ${isSelected ? 'is-selected' : ''}`}
      data-location-id={location.id}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onClick();
      }}
    >
      <div className="location-card-header">
        <h3 className="location-card-name">{location.name}</h3>
        {/* Step 4: the badge shows the legend cost word of the type. */}
        <span className="location-card-type">
          {location.source === 'bcyf'
            ? 'BCYF Center'
            : (MARKER_LABELS[location.type] ?? 'Cost to confirm')}
        </span>
      </div>

      {hours && (
        <div
          className={`location-card-hours ${isOpen === true ? 'is-open' : isOpen === false ? 'is-closed' : ''}`}
        >
          <span className="location-card-hours-dot"></span>
          <span className="location-card-hours-label">
            {isOpen === true ? 'Open' : isOpen === false ? 'Closed' : 'Hours available'}
          </span>
        </div>
      )}

      <p className="location-card-address">{location.address}</p>

      <div className="location-card-activities">
        {(location.activities || []).map((activity, idx) => (
          <span key={idx} className="location-card-activity-tag">
            {activity.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </span>
        ))}
      </div>

      <div className="location-card-footer">
        <div className="location-card-source">
          <span className="location-card-source-icon" aria-hidden="true">
            ✓
          </span>
          {/* Step 6: the footer source text repeats the step 4 badge text. */}
          {location.source === 'bcyf'
            ? 'BCYF Center'
            : (MARKER_LABELS[location.type] ?? 'Cost to confirm')}
        </div>
        {location.cost_tier && <span className="location-card-cost">{location.cost_tier}</span>}

        <div className="location-card-meta">
          {location.walk_minutes && location.mbta_station && (
            <span className="location-card-transit">
              🚶 {location.walk_minutes}m from {location.mbta_station}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default LocationCard;
