/** Asks how a visit went and credits the answer to a ZIP code. */

import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { reportVisitOutcome, type VisitOutcome as Outcome } from '../lib/api';
import { currentVisitId } from '../personas/visit';
import './repairs.css';

const ANSWERS: Array<{ outcome: Outcome; label: string }> = [
  { outcome: 'repaired', label: 'It was repaired' },
  { outcome: 'donated', label: 'I gave it away' },
  { outcome: 'unresolved', label: 'It did not work out' },
];

const MASSACHUSETTS_ZIP = /^0(1\d|2[0-7])\d{2}$/;

interface VisitOutcomeProps {
  placeId: string;
  /** Fills in the ZIP code when the visitor already gave one. */
  zipcode?: string;
  /** Runs once the answer is saved, so the page does not ask again. */
  onAnswered: () => void;
}

export function VisitOutcome({ placeId, zipcode: knownZip = '', onAnswered }: VisitOutcomeProps) {
  const [zipcode, setZipcode] = useState(MASSACHUSETTS_ZIP.test(knownZip) ? knownZip : '');
  const [weight, setWeight] = useState('');
  const [status, setStatus] = useState<'asking' | 'sending' | 'sent'>('asking');
  const [problem, setProblem] = useState('');

  const answer = async (outcome: Outcome) => {
    if (!MASSACHUSETTS_ZIP.test(zipcode)) {
      setProblem('Enter a five-digit Massachusetts ZIP code.');
      return;
    }
    const pounds = Number(weight);
    if (weight && !(pounds > 0 && pounds <= 500)) {
      setProblem('Enter a weight between 0 and 500 pounds, or leave it blank.');
      return;
    }
    setProblem('');
    setStatus('sending');
    try {
      await reportVisitOutcome({
        visit_id: currentVisitId(),
        place_id: placeId,
        zipcode,
        outcome,
        weight_lb: weight ? pounds : null,
      });
      setStatus('sent');
      onAnswered();
    } catch {
      setProblem('Your answer was not saved. Try again.');
      setStatus('asking');
    }
  };

  if (status === 'sent') {
    return (
      <section className="visit-outcome" role="status">
        <h2>Thank you</h2>
        <p>
          Your answer counts for {zipcode}. <Link to="/impact">See what each area kept in use</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="visit-outcome" aria-labelledby="visit-outcome-heading">
      <h2 id="visit-outcome-heading">Did it work out?</h2>
      <p>
        Your answer is anonymous. We keep it with this place, your ZIP code, the weight, the date, and
        what you searched for.
      </p>
      <div className="repair-form-fields">
        <label htmlFor="outcome-zip">
          Your ZIP code
          <input
            id="outcome-zip"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            value={zipcode}
            onChange={(event) => setZipcode(event.target.value.trim())}
          />
        </label>
        <label htmlFor="outcome-weight">
          About how many pounds does the item weigh? (optional)
          <input
            id="outcome-weight"
            type="number"
            inputMode="decimal"
            min="0.1"
            max="500"
            step="0.1"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
          />
        </label>
        {problem && (
          <p className="registration-field-error" role="alert">
            {problem}
          </p>
        )}
      </div>
      <div className="decision-actions">
        {ANSWERS.map(({ outcome, label }) => (
          <button
            key={outcome}
            className="decision-button decision-button--secondary"
            type="button"
            disabled={status === 'sending'}
            onClick={() => void answer(outcome)}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
