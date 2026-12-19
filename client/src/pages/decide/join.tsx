import { useEffect, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { DecisionLayout } from '../../decision';
import { getLocations } from '../../lib/api/locations';

/**
 * Renders route `/decide/join`, which lists four ways to take part. The ways are volunteer, host a
 * repair event, offer a skill, and donate an item.
 *
 * @remarks
 * Steps in the order the page runs them:
 *
 * 1. `JoinPage` starts with `donationCount` as `null`.
 * 2. After the first render, an effect requests one location with the activity `donation_drop`.
 *    `limit: 1` keeps the response small, because the page reads only `meta.total`.
 * 3. A successful response stores `meta.total` in `donationCount`. A failed response keeps it `null`.
 * 4. The donate row reads `The app lists N donation drop-off points.` when `donationCount` is a
 *    number. Otherwise it reads `Donation drop-off points are listed in the app.`.
 * 5. The donate row links to `/decide/reuse` with `goal=reuse`. The volunteer, host, and skill rows
 *    state that the app lists no such offers and name the nearest step: contact a provider.
 * 6. The page links to `/decide` and to `/explore`. Back navigates to `/decide`.
 *
 * The count comes from the locations API on each mount, so the sentence follows the data.
 */
export const Route = createFileRoute('/decide/join')({
  component: JoinPage,
});

function JoinPage() {
  const navigate = useNavigate();
  const [donationCount, setDonationCount] = useState<number | null>(null);

  // Steps 2 and 3. `live` turns false in the cleanup, so a response that arrives after the
  // page unmounts leaves the state unchanged.
  useEffect(() => {
    let live = true;
    void getLocations({ limit: 1, activity: 'donation_drop' })
      .then(({ meta }) => {
        if (live) setDonationCount(meta.total);
      })
      .catch(() => {
        // Step 3: `donationCount` stays `null`, so step 4 reads the row without a number.
      });
    return () => {
      live = false;
    };
  }, []);

  // Steps 4 to 6: render the intro, the four rows, and the two action links.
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
