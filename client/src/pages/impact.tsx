/**
 * @fileoverview impact.tsx
 *
 * Shows what neighborhoods have achieved together: items repaired, items given away, and the
 * points and credits that came with them.
 *
 * The numbers belong to ZIP codes and never to people. A ZIP code with very little activity is
 * left out, since a count of one could give someone away.
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { DecisionEmptyState, DecisionLayout } from '../decision';
import { getAreaImpact, getUsageTotals, type ImpactTotals, type UsageTotals } from '../lib/api';
import { withReference } from '../lib/errors/errorCatalog';
import { describePersona } from '../personas/persona';
import '../repairs/repairs.css';

/** Puts this page at `/impact`. */
export const Route = createFileRoute('/impact')({ component: ImpactPage });

/** Writes a number with commas, such as 12,345. */
const count = (value: number) => value.toLocaleString('en-US');

/** How many personas the list shows. The most common ones say enough. */
const PERSONAS_SHOWN = 10;

/** Draws the page. */
function ImpactPage() {
  const navigate = useNavigate();
  const [totals, setTotals] = useState<ImpactTotals | 'loading' | 'failed'>('loading');
  const [usage, setUsage] = useState<UsageTotals>();
  const [attempt, setAttempt] = useState(0);
  // Why the numbers did not load. It may carry a reference code.
  const [failure, setFailure] = useState<unknown>();

  /**
   * Gets the numbers. The part about visits is an extra. When it is missing, the rest still
   * shows.
   */
  useEffect(() => {
    let left = false;
    getAreaImpact().then(
      (found) => {
        if (!left) setTotals(found);
      },
      (error: unknown) => {
        if (left) return;
        setFailure(error);
        setTotals('failed');
      },
    );
    // These numbers are an extra. When they do not come, the page leaves them out.
    getUsageTotals().then(
      (found) => {
        if (!left) setUsage(found);
      },
      () => undefined,
    );
    return () => {
      left = true;
    };
  }, [attempt]);

  /** Goes back to the start page. */
  const goHome = () => void navigate({ to: '/' });

  if (totals === 'loading' || totals === 'failed') {
    return (
      <DecisionLayout onBack={goHome} backLabel="Back to start">
        {totals === 'loading' ? (
          <div className="decision-loading" role="status">
            Loading the totals…
          </div>
        ) : (
          <DecisionEmptyState
            title="The totals did not load"
            actionLabel="Try again"
            onAction={() => {
              setTotals('loading');
              setAttempt((tries) => tries + 1);
            }}
          >
            <p>{withReference('We could not reach the totals just now.', failure)}</p>
          </DecisionEmptyState>
        )}
      </DecisionLayout>
    );
  }

  const { total, areas, areas_not_shown: notShown } = totals;
  const numbers: Array<[string, number]> = [
    ['items repaired', total.items_repaired],
    ['items given away', total.items_donated],
    ['points', total.points],
    ['credits', total.credits],
  ];
  return (
    <DecisionLayout onBack={goHome} backLabel="Back to start" mainClassName="decision-main--wide request-page">
      <h1 className="decision-title">What our neighborhoods kept in use</h1>
      <p>
        Each repair or gift earns points for the ZIP code it came from, and each pound kept in use
        earns one credit. We count areas, never people.
      </p>
      <h2>Everyone together</h2>
      <Numbers numbers={numbers} />
      <h2>By ZIP code</h2>
      {areas.length > 0 ? (
        <table className="impact-areas">
          <thead>
            <tr>
              <th scope="col">ZIP code</th>
              <th scope="col">Items</th>
              <th scope="col">Points</th>
              <th scope="col">Credits</th>
              <th scope="col">Badges</th>
            </tr>
          </thead>
          <tbody>
            {areas.map((area) => (
              <tr key={area.zipcode}>
                <th scope="row">{area.zipcode}</th>
                <td>{count(area.items_repaired + area.items_donated)}</td>
                <td>{count(area.points)}</td>
                <td>{count(area.credits)}</td>
                <td>{area.badges.join(', ') || 'None yet'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No ZIP code has enough reports to show yet. The totals above include every report.</p>
      )}
      {areas.length > 0 && notShown > 0 && (
        <p>
          {notShown === 1 ? '1 more ZIP code has' : `${notShown} more ZIP codes have`} too few reports
          to show. The totals above include them.
        </p>
      )}
      {usage && <Usage usage={usage} />}
    </DecisionLayout>
  );
}

/** A row of big numbers with a word under each. */
function Numbers({ numbers }: { numbers: Array<[string, number]> }) {
  return (
    <ul className="impact-numbers">
      {numbers.map(([label, value]) => (
        <li key={label}>
          <strong>{count(value)}</strong> {label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Shows how people use the site: how many visits, what they did, and what they were looking
 * for.
 */
function Usage({ usage: { total, personas } }: { usage: UsageTotals }) {
  return (
    <>
      <h2>How people use this tool</h2>
      <Numbers
        numbers={[
          ['visits', total.visits],
          ['searches', total.searches],
          ['places opened', total.places_opened],
          ['calls, directions, and website visits', total.contacts],
        ]}
      />
      {personas.length > 0 && (
        <table className="impact-areas">
          <caption>The most common sets of answers</caption>
          <thead>
            <tr>
              <th scope="col">Answers</th>
              <th scope="col">Visits</th>
              <th scope="col">Contacts</th>
            </tr>
          </thead>
          <tbody>
            {personas.slice(0, PERSONAS_SHOWN).map(({ persona, visits, contacts }) => (
              <tr key={describePersona(persona)}>
                <th scope="row">{describePersona(persona)}</th>
                <td>{count(visits)}</td>
                <td>{count(contacts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
