/**
 * @fileoverview join.tsx
 *
 * The page for people who would like to help: ways to join in, from giving things away to
 * fixing them for others.
 */

import { useEffect, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { DecisionLayout } from '../../decision';
import { getLocations } from '../../lib/api/locations';

/** Puts this page at `/decide/join`. */
export const Route = createFileRoute('/decide/join')({
  component: JoinPage,
});

/** Draws the page. It also says how many places take donations, when we can find out. */
function JoinPage() {
  const navigate = useNavigate();
  const [donationCount, setDonationCount] = useState<number | null>(null);

  /** Asks the server for that number. The page reads fine without it, so a failure stays quiet. */
  useEffect(() => {
    let live = true;
    void getLocations({ limit: 1, activity: 'donation_drop' })
      .then(({ meta }) => {
        if (live) setDonationCount(meta.total);
      })
      .catch(() => {
        // The sentence works without the number too.
      });
    return () => {
      live = false;
    };
  }, []);

  // An introduction, four ways to help, and two links.
  return (
    <DecisionLayout onBack={() => void navigate({ to: '/decide' })}>
      <p className="decision-kicker">Take part</p>
      <h1 className="decision-title">Take part in the circular economy</h1>
      <p className="decision-intro">
        Taking part means finding a way to keep an item in use — repaired, passed on, or
        recycled — instead of throwing it away.
      </p>
      <p className="decision-intro">
        You do not need an account. The list below says what you can do today, and where
        the app has nothing listed yet it says so plainly instead of sending you to a
        dead end.
      </p>

      <section className="join-ways" aria-labelledby="join-ways-heading">
        <h2 id="join-ways-heading">Ways to take part</h2>
        <ul>
          <li>
            <h3>Volunteer your time</h3>
            <p>
              No volunteer roles are listed in the app yet. The app lists places, not
              people who need help.
            </p>
            <p>
              Nearest step: browse the providers near you and contact one to ask whether
              it takes volunteers.
            </p>
          </li>
          <li>
            <h3>Host a repair event</h3>
            <p>
              No hosting information is listed yet — no venues, dates, or host sign-up.
            </p>
            <p>
              Nearest step: browse the providers near you and contact one to ask whether
              it hosts repair events.
            </p>
          </li>
          <li>
            <h3>Offer a skill</h3>
            <p>No skill offers are listed yet.</p>
            <p>
              Nearest step: browse the providers near you and contact one to ask whether
              it needs your skill.
            </p>
          </li>
          <li>
            <h3>Donate an item you no longer need</h3>
            <p>
              {donationCount === null
                ? 'Donation drop-off points are listed in the app.'
                : `The app lists ${donationCount} donation drop-off points.`}
            </p>
            <p>
              <Link to="/decide/reuse" search={{ goal: 'reuse' }}>
                Find donation options
              </Link>
            </p>
          </li>
        </ul>
      </section>

      <div className="decision-actions">
        <Link className="decision-button" to="/decide">
          Start the decide flow
        </Link>
        <Link className="decision-button decision-button--secondary" to="/explore">
          Browse providers near you
        </Link>
      </div>
    </DecisionLayout>
  );
}
