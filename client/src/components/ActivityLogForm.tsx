/**
 * Records a completed circular-economy action in a modal form.
 *
 * The visitor picks one or more action chips, names the item, and may add the money saved and
 * notes. The form previews the CO₂ and credit estimate and sends the activity to the API with
 * `logActivity`. It then records the week for the activity streak with `recordActivity`. A
 * success view shows the estimate for 3 seconds before the modal closes.
 */
import React, { useState, useEffect } from 'react';
import type { Location } from '../lib/types';
import { isServiceMissing, logActivity } from '../lib/api';
import { recordActivity } from '../lib/streaks';
import { estimateMultiImpact } from '../lib/co2';
import '../styles/forms.css';
import './ActivityLogForm.css';

/**
 * Lists the action chips in display order. Each `value` is a key of `CO2_PER_ACTION` and
 * `CREDITS_PER_ACTION` in `lib/co2.ts`, which the preview reads. A value outside those tables
 * previews as 0 kg and 0 credits.
 */
const ACTION_CHIPS = [
  { value: 'repair', label: 'Repair' },
  { value: 'donate', label: '🎁 Donate' },
  { value: 'swap', label: '🔄 Swap' },
  { value: 'recycle', label: 'Recycle' },
  { value: 'mend', label: '🧵 Mend' },
  { value: 'compost', label: '🌿 Compost' },
  { value: 'refurbish', label: '🛠️ Refurbish' },
];

interface ActivityLogFormProps {
  /** Names the provider where the action happened. It adds `location_id` and `location_name` to the
   * payload and a `Location` row to the preview. Absent or `null` omits both fields. */
  location?: Location | null;
  /** Fires on the X button, a click on the overlay, the Escape key and the end of the success view. */
  onClose: () => void;
  /** Fires once after the success view, before the final `onClose`. */
  onSuccess?: () => void;
}

/**
 * Renders the modal form.
 *
 * @remarks
 * The form is valid when at least one action is chosen and `item` has a non-blank trim. The
 * submit button stays disabled while the form is invalid or a send is in progress.
 *
 * A submit runs these steps:
 * 1. A submit event on an invalid form returns. Otherwise the form sets `isSubmitting` and clears
 *    the previous error.
 * 2. It builds the payload field by field:
 *    - `date` is the current time as an ISO string.
 *    - `action` joins the chosen action values with `, ` in the order the visitor chose them.
 *    - `item` is the typed text as entered.
 *    - `location_id` and `location_name` come from `location`, or are `undefined`.
 *    - `savings` is `parseFloat` of the money field, or 0 for an empty or non-numeric field.
 *    - `notes` is the notes text, or `undefined` when the text is empty.
 * 3. `logActivity` sends the payload as a `POST` to the activities endpoint under `API_BASE`.
 * 4. On success, `recordActivity` updates the weekly streak and the success view replaces the form.
 *    After 3000 ms the form calls `onSuccess` and then `onClose`.
 * 5. On failure, a missing route sets `error` to the missing-service sentence. Otherwise `error`
 *    holds the error message, or `Failed to log activity` for a value that is not an `Error`. The
 *    form stays open with the entered values.
 * 6. `isSubmitting` returns to `false` in both cases.
 *
 * The success view shows the CO₂ figure and the equivalency of the estimate, and the credits when
 * they are above 0.
 *
 * Failure residue: a failed send leaves the form open with every entered value and sets `error`.
 * One `catch` covers `logActivity` and `recordActivity`. A throw from `recordActivity` after the
 * server accepted the activity shows the error and skips the success view. A resubmit sends a new
 * `date` in a second request.
 *
 * Overlap: the submit button is disabled while `isSubmitting` is `true`. A close during the send
 * leaves the request running, and on success the form still calls `recordActivity` and starts the
 * timer. The 3000 ms timer has no cleanup, so a close during the success view is followed by
 * `onSuccess` and a second `onClose`.
 */
const ActivityLogForm: React.FC<ActivityLogFormProps> = ({ location, onClose, onSuccess }) => {
  const [actions, setActions] = useState<Set<string>>(new Set());
  const [item, setItem] = useState('');
  const [notes, setNotes] = useState('');
  const [savings, setSavings] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  // The Escape key calls `onClose` while the form is mounted. The effect re-subscribes when
  // `onClose` changes.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // The preview estimate exists once an action is chosen. Validity adds a non-blank item.
  const impact = actions.size > 0 ? estimateMultiImpact([...actions]) : null;
  const isFormValid = actions.size > 0 && item.trim().length > 0;

  // A chip click adds the value to the set, or removes it when present. The set is copied, so
  // each toggle gives React a new value.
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

  // The step 2 label follows the choice: a generic question for none, a verb question for one
  // action, and an item question for several.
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

      // The streak records the week after the server accepted the activity.
      recordActivity();
      setSuccess(true);
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 3000);
    } catch (err) {
      if (isServiceMissing(err)) setError('This server does not record activities yet.');
      else setError(err instanceof Error ? err.message : 'Failed to log activity');
    } finally {
      setIsSubmitting(false);
    }
  };

  // The overlay closes the form on a click. The modal stops propagation, so clicks inside it stay inside.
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
          // The form reads in this order:
          // 1. The action chips, which toggle one action each.
          // 2. The item field, which shows after the first chosen action.
          // 3. The preview of CO₂, equivalency, credits and provider name once the form is valid.
          // 4. The optional money and notes fields behind the details toggle.
          // 5. The error line and the submit button.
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

            {error && <div className="alf-error form-error">{error}</div>}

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

export default ActivityLogForm;
