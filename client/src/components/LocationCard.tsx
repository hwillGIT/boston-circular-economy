/**
 * @fileoverview LocationCard.tsx
 *
 * One place in the list of the Explore page, with just enough to decide whether to open it.
 */

import React from 'react';
import type { Location } from '../lib/types';
import { MARKER_LABELS } from '../lib/types';
import './LocationCard.css';

/** What the card needs. */
export interface LocationCardProps {
  /** The place. */
  location: Location;
  /** Runs when the card is picked. */
  onClick: () => void;
  /** Runs when the mouse moves onto the card. */
  onMouseEnter?: () => void;
  /** Runs when the mouse moves away again. */
  onMouseLeave?: () => void;
  /** Whether to show it as pointed at, for example from the map. */
  isHovered?: boolean;
  /** Whether it is the chosen place. */
  isSelected?: boolean;
}

/**
 * Draws the card.
 *
 * It says "Open" or "Closed" for the whole day, and only when the hours name today in full, as in
 * "Monday 9-5". OpenStreetMap writes "Mo-Fr 09:00-17:00" instead. Those places show "Hours
 * available", and the visitor finds the hours in the details.
 */
const LocationCard: React.FC<LocationCardProps> = ({
  location,
  onClick,
  onMouseEnter,
  onMouseLeave,
  isHovered = false,
  isSelected = false,
}) => {
  // `true` means open today, `false` means closed today, and `null` means we do not know.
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
        {/* What it costs, in the same words as the legend. */}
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
          {/* City youth centers show their name here. Every other place repeats what it costs. */}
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

/** Lets other files use the card. */
export default LocationCard;
