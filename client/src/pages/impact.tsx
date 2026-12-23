/** Serves `/impact`, which shows what each ZIP code has kept in use. It never names or ranks a person. */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { DecisionEmptyState, DecisionLayout } from '../decision';
import { getAreaImpact, type ImpactTotals } from '../lib/api';
import '../repairs/repairs.css';

export const Route = createFileRoute('/impact')({ component: ImpactPage });

const count = (value: number) => value.toLocaleString('en-US');

function ImpactPage() {
  const navigate = useNavigate();
  const [totals, setTotals] = useState<ImpactTotals | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    getAreaImpact().then(
      (found) => {
        if (!left) setTotals(found);
      },
      () => {
        if (!left) setTotals('failed');
      },
    );
    return () => {
      left = true;
    };
  }, [attempt]);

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
            <p>We could not reach the totals just now.</p>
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
      <ul className="impact-numbers">
        {numbers.map(([label, value]) => (
          <li key={label}>
            <strong>{count(value)}</strong> {label}
          </li>
        ))}
      </ul>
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
        <p>No ZIP code has enough reports to show yet.</p>
      )}
      {notShown > 0 && (
        <p>
          {notShown === 1 ? '1 more ZIP code has' : `${notShown} more ZIP codes have`} too few reports
          to show. The totals above include them.
        </p>
      )}
    </DecisionLayout>
  );
}
