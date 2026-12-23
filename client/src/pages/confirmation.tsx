/**
 * @fileoverview confirmation.tsx
 *
 * The page after a sign-up: it worked, and here is what happens next.
 */

import { isLocationId, type LocationId } from '../lib/types';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  DecisionEmptyState,
  DecisionLayout,
  parseSearchParams,
  searchContext,
  type SearchParams,
} from '../decision';
import { getLocation } from '../lib/api';
import { withReference } from '../lib/errors/errorCatalog';
import { readRegistration, type SavedRegistration } from '../lib/registrationStore';

/** Puts this page at `/confirmation` and reads its address. */
export const Route = createFileRoute('/confirmation')({
  validateSearch: (search) => parseConfirmationSearchParams(search),
  component: ConfirmationPage,
});

/** What the address says: which sign-up, at which place, and the search that led there. */
export interface ConfirmationSearchParams extends SearchParams {
  /** The number of the sign-up. */
  registration?: string | number;
  /** The name tag of the place. */
  location?: string | number;
}

/** Picks those out of the address without judging them. */
export function parseConfirmationSearchParams(
  raw: Record<string, unknown>,
): ConfirmationSearchParams {
  /** Keeps a value only when it could be a name tag or a number. */
  const asId = (value: unknown): string | number | undefined =>
    typeof value === 'string' || (typeof value === 'number' && Number.isInteger(value))
      ? value
      : undefined;
  return {
    ...searchContext(parseSearchParams(raw)),
    registration: asId(raw.registration),
    location: asId(raw.location),
  };
}

/** The verdict on the address: good, or a list of what is wrong with it. */
export type ConfirmationCheck =
  | { valid: true; params: { registrationId: number; locationId: LocationId } }
  | { valid: false; problems: string[] };

/** Checks the address, and explains every problem in a full sentence. */
export function checkConfirmationParams(search: ConfirmationSearchParams): ConfirmationCheck {
  const problems: string[] = [];
  /** Turns a value into a number, or notes the problem. */
  const toId = (value: string | number | undefined, label: string): number | null => {
    const id = typeof value === 'number' ? value : Number(value);
    if (value === undefined || !Number.isInteger(id) || id <= 0) {
      problems.push(`${label} is missing or not a valid number.`);
      return null;
    }
    return id;
  };
  const registrationId = toId(search.registration, 'Registration');
  // The router turns a name tag made of digits into a number. This turns it back into text.
  const locationId = search.location === undefined ? undefined : String(search.location);
  if (!isLocationId(locationId)) problems.push('Provider is missing or not valid.');
  if (registrationId === null || !isLocationId(locationId)) {
    return { valid: false, problems };
  }
  return { valid: true, params: { registrationId, locationId } };
}

/**
 * What the page is showing.
 *
 * - `loading`: one moment.
 * - `not-found`: this tab does not know the sign-up.
 * - `load-error`: the place could not be loaded.
 * - `found`: everything is here.
 */
type LoadState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'load-error'; error: unknown }
  | { status: 'found'; registration: SavedRegistration; providerName: string; providerPhone?: string };

/**
 * Draws the page.
 *
 * The visitor's name and phone number come from this tab, and never from the server. Someone
 * else who opens the same link learns nothing about them.
 */
function ConfirmationPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const check = checkConfirmationParams(search);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // Goes up by one with every "Try again", which loads everything once more.
  const [attempt, setAttempt] = useState(0);

  /**
   * Looks up the sign-up in this tab, and gets the name and phone number of the place from the
   * server.
   */
  useEffect(() => {
    if (!check.valid) return;
    const { registrationId, locationId } = check.params;
    const registration = readRegistration(registrationId, locationId);
    if (!registration) {
      setState({ status: 'not-found' });
      return;
    }
    let cancelled = false;
    getLocation(locationId)
      .then((location) => {
        if (cancelled) return;
        setState({
          status: 'found',
          registration,
          providerName: location.name,
          providerPhone: location.phone,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'load-error', error });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(search), attempt]);

  // The search that led here, if there was one.
  const link = searchContext(search);
  /** Goes back to the place, or to the first question when the address was no good. */
  const backToProvider = () =>
    check.valid
      ? void navigate({
          to: '/options/$optionId',
          params: { optionId: `location-${check.params.locationId}` },
          search: link,
        })
      : void navigate({ to: '/decision/goal' });

  // The address does not work. Say what is wrong and where to go instead.
  if (!check.valid) {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={() => void navigate({ to: '/decision/goal' })}
        backLabel="Back to decide"
      >
        <p className="decision-kicker">Registration</p>
        <h1 className="decision-title">Registration received</h1>
        <DecisionEmptyState title="We could not find this registration">
          <p>
            This confirmation link does not name a registration we have recorded. The link may be
            mistyped, or the registration may have been recorded for a different provider.
          </p>
          <ul>
            {check.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/' })}
            >
              Start over
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  // Loading, unknown to this tab, or a problem with the server.
  if (state.status === 'loading') {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={backToProvider}
        backLabel="Back to provider"
      >
        <p className="decision-kicker">Registration</p>
        <h1 className="decision-title">Registration received</h1>
        <div className="decision-loading" role="status">
          Loading your registration…
        </div>
      </DecisionLayout>
    );
  }

  if (state.status === 'not-found') {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={backToProvider}
        backLabel="Back to provider"
      >
        <p className="decision-kicker">Registration</p>
        <h1 className="decision-title">Registration received</h1>
        <DecisionEmptyState title="We cannot show this registration here">
          <p>
            The name and contact of a registration stay in the browser tab that sent it. Open this
            page in that tab, or contact the provider.
          </p>
          <div className="decision-actions decision-actions--centered">
            <button className="decision-button" type="button" onClick={backToProvider}>
              Back to provider
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  if (state.status === 'load-error') {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={backToProvider}
        backLabel="Back to provider"
      >
        <p className="decision-kicker">Registration</p>
        <h1 className="decision-title">Registration received</h1>
        <DecisionEmptyState
          title="The confirmation did not load"
          actionLabel="Try again"
          onAction={() => {
            setState({ status: 'loading' });
            setAttempt((count) => count + 1);
          }}
        >
          <p>
            {withReference(
              'We could not load the registration right now. Your request is still recorded.',
              state.error,
            )}
          </p>
          <div className="decision-actions decision-actions--centered">
            <button className="decision-button" type="button" onClick={backToProvider}>
              Back to provider
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  // Everything is here. The next page gets the numbers it needs in its address.
  const { registration, providerName, providerPhone } = state;
  // How the visitor found the place decides where the buttons lead.
  const { context } = registration;

  return (
    <DecisionLayout
      mainClassName="decision-main--wide"
      onBack={backToProvider}
      backLabel="Back to provider"
    >
      <p className="decision-kicker">Registration</p>
      <h1 className="decision-title">Registration received</h1>
      <section
        className="registration-confirmation"
        aria-labelledby="registration-done-heading"
        role="status"
      >
        <h2 id="registration-done-heading">Request recorded</h2>
        <p>
          We&rsquo;ve recorded your request with {providerName}. The provider will confirm by
          phone &mdash; this is not a booking yet.
        </p>
        <dl className="registration-record">
          <div>
            <dt>Name</dt>
            <dd>{registration.name}</dd>
          </div>
          <div>
            <dt>Contact</dt>
            <dd>{registration.contact}</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>{providerName}</dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="what-happens-next-heading">
        <h2 id="what-happens-next-heading">What happens next</h2>
        <p>
          Wait for the provider&rsquo;s call before travelling. If you do not hear back, call the
          provider directly.
        </p>
        {providerPhone && <p>The provider&rsquo;s phone number is {providerPhone}.</p>}
      </section>
      <div className="decision-actions">
        <button
          className="decision-button"
          type="button"
          onClick={() =>
            void navigate({
              to: '/repair-form',
              search: {
                registration: registration.id,
                location: check.params.locationId,
                ...link,
              },
            })
          }
        >
          View repair form
        </button>
      </div>
      <div className="decision-actions">
        <button
          className="decision-button decision-button--secondary"
          type="button"
          onClick={backToProvider}
        >
          Back to provider
        </button>
      </div>
      <div className="decision-actions">
        {context.kind !== 'listing' && (
          <button
            className="decision-button decision-button--secondary"
            type="button"
            onClick={() =>
              void (context.kind === 'search'
                ? navigate({ to: '/search', search: context.link })
                : navigate({ to: '/results', search: context.results }))
            }
          >
            Back to results
          </button>
        )}
        {/* Someone who came straight to the place has no list to go back to, so this leads
            to the start. */}
        <button
          className="decision-button decision-button--secondary"
          type="button"
          onClick={() => void navigate({ to: '/' })}
        >
          {context.kind === 'listing' ? 'Back to start' : 'Start over'}
        </button>
      </div>
    </DecisionLayout>
  );
}
