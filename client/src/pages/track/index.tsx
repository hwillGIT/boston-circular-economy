/**
 * @fileoverview index.tsx
 *
 * The page for people who have a tracking code on a piece of paper and want to see their
 * request.
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DecisionLayout } from '../../decision';
import '../../repairs/repairs.css';

/** Puts this page at `/track`. */
export const Route = createFileRoute('/track/')({ component: TrackEntryPage });

/**
 * Asks for the code and opens the request. It takes the code with or without the dash, in large
 * or small letters.
 */
function TrackEntryPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const typed = code.trim();

  return (
    <DecisionLayout onBack={() => void navigate({ to: '/' })} backLabel="Back to start" mainClassName="request-page">
      <h1 className="decision-title">Check a repair request</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (typed) void navigate({ to: '/track/$code', params: { code: typed } });
        }}
      >
        <div className="repair-form-fields">
          <label htmlFor="tracking-code">
            Tracking code
            <input
              id="tracking-code"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              required
              aria-describedby="tracking-code-help"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <p id="tracking-code-help" className="decision-field-help">
            It has eight letters and numbers, such as 7X9K-4MRT. You got it when you sent your
            request.
          </p>
        </div>
        <button className="decision-button" type="submit">
          Check request
        </button>
      </form>
    </DecisionLayout>
  );
}
