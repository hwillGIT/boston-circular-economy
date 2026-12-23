/**
 * @fileoverview ActivityLogForm.tsx
 *
 * The little form where visitors write down what they did, such as repairing a lamp. It gives
 * an estimate of the CO2 they saved, which feels good and keeps people going.
 */

import React, { useState, useEffect } from 'react';
import type { Location } from '../lib/types';
import { isServiceMissing, logActivity } from '../lib/api';
import { ERROR_CATALOG, type ErrorDefinition } from '../lib/errors/errorCatalog';
import { withCause } from '../lib/errors/explainError';
import { recordActivity } from '../lib/streaks';
import { estimateMultiImpact } from '../lib/co2';
import '../styles/forms.css';
import './ActivityLogForm.css';

/** Everything a visitor can have done. Several can be picked together. */
const ACTION_CHIPS = [
  { value: 'repair', label: 'Repair' },
  { value: 'donate', label: '🎁 Donate' },
  { value: 'swap', label: '🔄 Swap' },
  { value: 'recycle', label: 'Recycle' },
  { value: 'mend', label: '🧵 Mend' },
  { value: 'compost', label: '🌿 Compost' },
  { value: 'refurbish', label: '🛠️ Refurbish' },
];

/** What the form needs. */
interface ActivityLogFormProps {
  /** The place where it happened, if they opened the form from a place. */
  location?: Location | null;
  /** Runs when the visitor closes the form. */
  onClose: () => void;
  /** Runs when the activity has been saved. */
  onSuccess?: () => void;
}

/** Draws the form and saves the activity. */
const ActivityLogForm: React.FC<ActivityLogFormProps> = ({ location, onClose, onSuccess }) => {
  const [actions, setActions] = useState<Set<string>>(new Set());
  const [item, setItem] = useState('');
  const [notes, setNotes] = useState('');
  const [savings, setSavings] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ErrorDefinition | null>(null);
  const [success, setSuccess] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  /** Closes the form with the Escape key, the way people expect. */
  useEffect(() => {
    /** Listens for the Escape key. */
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Show the estimate as soon as an action is picked. The form can be sent once an item is
  // filled in too.
  const impact = actions.size > 0 ? estimateMultiImpact([...actions]) : null;
  const isFormValid = actions.size > 0 && item.trim().length > 0;

  /** Picks an action, or lets go of it when it was already picked. */
  const toggleAction = (value: string) => {
    setActions((prev) => {
      const next = new Set(prev);
      if (next.has(value)) {
        next.delete(value);
      } else {
        next.add(value);
      }
      return next;
    });
  };

  /**
   * Asks the next question in fitting words. Someone who picked "Repair" reads "What did you
   * repair?"
   */
  const getPlaceholder = () => {
    if (actions.size === 0) return 'What did you do?';
    if (actions.size === 1) {
      const a = [...actions][0];
      const labels: Record<string, string> = {
        repair: 'What did you repair?',
        donate: 'What did you donate?',
        swap: 'What did you swap?',
        recycle: 'What did you recycle?',
        mend: 'What did you mend?',
        compost: 'What did you compost?',
        refurbish: 'What did you refurbish?',
      };
      return labels[a] || 'What did you do?';
    }
    return 'What items were involved?';
  };

  /**
   * Saves the activity, adds to the visitor's streak, and says thank you. When saving fails,
   * the form keeps what was typed.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) return;

    setIsSubmitting(true);
    setError(null);

    try {
      await logActivity({
        date: new Date().toISOString(),
        action: [...actions].join(', '),
        item,
        location_id: location?.id ?? undefined,
        location_name: location?.name,
        savings: parseFloat(savings) || 0,
        notes: notes || undefined,
      });

      // Add to the streak only now, when we know the activity was saved.
      recordActivity();
      setSuccess(true);
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 3000);
    } catch (err) {
      if (isServiceMissing(err)) setError(ERROR_CATALOG.ACTIVITY_NOT_OFFERED);
      else setError(withCause(ERROR_CATALOG.ACTIVITY_NOT_SAVED, err));
    } finally {
      setIsSubmitting(false);
    }
  };

  // A click outside the form closes it. Clicks inside must not reach that outer layer.
  return (
    <div className="alf-overlay modal-overlay" onClick={onClose}>
      <div className="alf-modal" onClick={(e) => e.stopPropagation()}>
        <button className="alf-close" onClick={onClose} aria-label="Close form">
          ✕
        </button>

        {success ? (
          <div className="alf-success">
            <div className="alf-success-icon">✅</div>
            <h3>Activity Logged!</h3>
            <p>
              You prevented <strong>{impact?.co2} kg</strong> CO₂
              <br />— {impact?.equivalency}!
            </p>
            {impact?.credits ? <p>Eco streak: +{impact.credits} credits!</p> : null}
          </div>
        ) : (
          // From top to bottom: the actions, the item, the estimate, the optional extras, and
          // the button.
          <form onSubmit={handleSubmit} className="alf-body">
            <div className="alf-step">
              <label>1. What did you do?</label>
              <div className="alf-chips chip-container">
                {ACTION_CHIPS.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    className={`alf-chip chip-toggle ${actions.has(a.value) ? 'active' : ''}`}
                    onClick={() => toggleAction(a.value)}
                  >
                    {a.label}
                    {actions.has(a.value) && <span className="alf-chip-check">✓</span>}
                  </button>
                ))}
              </div>
            </div>

            <div className={`alf-step ${actions.size > 0 ? 'visible' : 'hidden'}`}>
              <label htmlFor="alf-item">2. {getPlaceholder()}</label>
              <input
                id="alf-item"
                type="text"
                value={item}
                onChange={(e) => setItem(e.target.value)}
                placeholder="e.g. Winter jacket, Toaster"
                required
                autoComplete="off"
                autoFocus={actions.size > 0}
                className="form-input txt-f"
              />
            </div>

            {isFormValid && impact && (
              <div className="alf-preview-panel">
                <div className="alf-preview-item">
                  <span>CO₂ prevented</span>
                  <strong>{impact.co2} kg</strong>
                </div>
                <div className="alf-preview-subtext">{impact.equivalency}</div>

                <div className="alf-preview-item">
                  <span>Credits earned</span>
                  <strong>{impact.credits} credits</strong>
                </div>

                {location && (
                  <div className="alf-preview-item">
                    <span>Location</span>
                    <strong>{location.name}</strong>
                  </div>
                )}
              </div>
            )}

            <div className="alf-optional-section">
              <button
                type="button"
                className="alf-optional-toggle"
                onClick={() => setShowOptional(!showOptional)}
              >
                Add details {showOptional ? '▲' : '▼'}
              </button>

              {showOptional && (
                <div className="alf-optional-fields">
                  <div className="alf-field">
                    <label htmlFor="alf-savings">Money saved ($)</label>
                    <input
                      id="alf-savings"
                      type="number"
                      min="0"
                      step="0.01"
                      value={savings}
                      onChange={(e) => setSavings(e.target.value)}
                      placeholder="0.00"
                      className="form-input txt-f"
                    />
                  </div>
                  <div className="alf-field">
                    <label htmlFor="alf-notes">Notes</label>
                    <textarea
                      id="alf-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Any extra details?"
                      rows={2}
                      className="form-input txt-f"
                    />
                  </div>
                </div>
              )}
            </div>

            {error && <div className="alf-error form-error">{error.message}</div>}

            <button
              type="submit"
              className="alf-submit-btn btn"
              disabled={!isFormValid || isSubmitting}
            >
              {isSubmitting ? <span className="alf-spinner"></span> : 'Log This Activity →'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

/** Lets other files use the form. */
export default ActivityLogForm;
