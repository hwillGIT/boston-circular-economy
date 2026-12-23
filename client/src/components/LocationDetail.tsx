/**
 * Renders the detail panel for one provider location: trust badge, contact actions, cost, hours,
 * verification date, features, activities, impact figures and two footer actions.
 *
 * The panel is a modal dialog over a backdrop. A click on the backdrop and the X button each call
 * `onClose`.
 */
import React, { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import type { Location } from '../lib/types';
import { costKindForServices, formatLastVerified } from '../lib/types';
import { recordEngagement } from '../personas/visit';
import './LocationDetail.css';

export interface LocationDetailProps {
  /** Supplies the provider to show. */
  location: Location;
  /** Fires on a click on the backdrop and on the X button. */
  onClose: () => void;
  /** Fires on the `Log This Activity` button. */
  onLogActivity: () => void;
}

/**
 * Renders the panel.
 *
 * @remarks
 * Each field of `location` has one display rule:
 * - `description`, `hours`, `phone` and `website` render when they are non-empty. `phone` adds a
 *   `tel:` link, and `website` adds a link that opens in a new tab.
 * - The `Directions` link always renders. It opens a Google Maps search of the URL-encoded address
 *   in a new tab.
 * - The cost line comes from `costKindForServices(location.services)`. It reads `Cost: Free.`,
 *   `Cost: Paid — price not provided.`, or a free-and-paid line. It reads
 *   `Cost: Cost to confirm — contact the provider.` when there are no services or one tier is unknown.
 * - The verification line always renders. `formatLastVerified` gives its text, which covers a
 *   missing date.
 * - `features` renders when the list has an item. `activities` always renders its section, with the
 *   raw activity strings.
 * - The impact section renders when `co2_saved`, `credits` or `helped_count` is truthy. Each figure
 *   renders when its own field is truthy.
 * - The feedback link goes to `/feedback` with the search `kind=provider` and `location` set to the
 *   location id.
 */
const LocationDetail: React.FC<LocationDetailProps> = ({ location, onClose, onLogActivity }) => {
  useEffect(() => recordEngagement('place_opened', location.id), [location.id]);

  // The badge starts as Community. Two rules replace it, in this order: a `bcyf` type or
  // source gives Municipal, then a `verified` source gives Verified Partner. The Verified
  // Partner badge follows the `source` value, and the cost of the services plays no part.
  let badgeIcon = 'IMPACT';
  let badgeText = 'Community';
  let badgeClass = 'badge-community';

  if (location.type === 'bcyf' || location.source === 'bcyf') {
    badgeIcon = '✓';
    badgeText = 'Municipal';
    badgeClass = 'badge-municipal';
  } else if (location.source === 'verified') {
    badgeIcon = '🛡️';
    badgeText = 'Verified Partner';
    badgeClass = 'badge-verified';
  }

  return (
    <>
      <div className="location-detail-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="location-detail-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-detail-title"
      >
        <div className="location-detail-header">
          <div>
            <div className={`location-trust-badge ${badgeClass}`}>
              <span className="badge-icon" aria-hidden="true">
                {badgeIcon}
              </span>{' '}
              {badgeText}
            </div>
            <h2 id="location-detail-title" className="location-detail-name">
              {location.name}
            </h2>
            <p className="location-detail-address">{location.address}</p>
          </div>
          <button className="location-detail-close" onClick={onClose} aria-label="Close details">
            ✕
          </button>
        </div>

        <div className="location-detail-body">
          {location.description && (
            <p className="location-detail-description">{location.description}</p>
          )}

          <div className="location-quick-actions">
            <a
              href={`https://maps.google.com/?q=${encodeURIComponent(location.address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="quick-action-pill"
              onClick={() => recordEngagement('directions', location.id)}
            >
              <span aria-hidden="true">MAP</span> Directions
            </a>
            {location.phone && (
              <a
                href={`tel:${location.phone}`}
                className="quick-action-pill"
                onClick={() => recordEngagement('call', location.id)}
              >
                <span aria-hidden="true">📞</span> Call
              </a>
            )}
            {location.website && (
              <a
                href={location.website}
                target="_blank"
                rel="noopener noreferrer"
                className="quick-action-pill"
                onClick={() => recordEngagement('website', location.id)}
              >
                <span aria-hidden="true">🌐</span> Website
              </a>
            )}
          </div>

          <div className="location-detail-info-grid">
            {/* The cost line comes from the services of the provider, in the cost words of the legend. */}
            <div className="info-item">
              <span className="info-icon" aria-hidden="true">
                $
              </span>
              <span>
                {(() => {
                  const kind = costKindForServices(location.services);
                  if (kind === 'free') return 'Cost: Free.';
                  if (kind === 'paid') return 'Cost: Paid — price not provided.';
                  if (kind === 'mixed')
                    return 'Cost: Free and paid — some services are free, some are paid.';
                  return 'Cost: Cost to confirm — contact the provider.';
                })()}
              </span>
            </div>
            {location.hours && (
              <div className="info-item">
                <span className="info-icon" aria-hidden="true">
                  🕒
                </span>
                <span>{location.hours}</span>
              </div>
            )}
            {/* The verification line always renders. A listing without a date states that no date is recorded. */}
            <div className="info-item">
              <span className="info-icon" aria-hidden="true">
                ✓
              </span>
              <span>{formatLastVerified(location.last_verified)}</span>
            </div>
          </div>

          {location.features && location.features.length > 0 && (
            <div className="location-detail-section">
              <h4 className="section-title">Features</h4>
              <div className="feature-chips">
                {location.features.map((feature, idx) => (
                  <span key={idx} className="feature-chip">
                    ✓ {feature}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="location-detail-section">
            <h4 className="section-title">Activities Available</h4>
            <div className="activity-tags">
              {(location.activities || []).map((activity, idx) => (
                <span key={idx} className="activity-tag">
                  {activity}
                </span>
              ))}
            </div>
          </div>

          {(location.co2_saved || location.credits || location.helped_count) && (
            <div className="location-detail-impact">
              <h4 className="section-title">Community Impact</h4>
              {location.helped_count && (
                <p className="social-proof">
                  <span aria-hidden="true">🌟</span> {location.helped_count} neighbors helped here
                </p>
              )}
              <div className="impact-metrics">
                {location.co2_saved && (
                  <div className="impact-metric">
                    <span className="impact-icon" aria-hidden="true">
                      IMPACT
                    </span>
                    <div>
                      <span className="impact-value">{location.co2_saved} kg</span>
                      <span className="impact-label">CO₂ Saved</span>
                    </div>
                  </div>
                )}
                {location.credits && (
                  <div className="impact-metric">
                    <span className="impact-icon" aria-hidden="true">
                      CREDITS
                    </span>
                    <div>
                      <span className="impact-value">Up to {location.credits}</span>
                      <span className="impact-label">Boston Credits</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="location-detail-actions">
          <button className="btn btn-primary cta-log-activity" onClick={onLogActivity}>
            Log This Activity
          </button>
          <Link
            to="/feedback"
            search={{ kind: 'provider', location: location.id }}
            className="btn"
          >
            Report a problem with this listing
          </Link>
        </div>
      </div>
    </>
  );
};

export default LocationDetail;
