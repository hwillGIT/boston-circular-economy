/**
 * Renders the registration confirmation page at `/confirmation`.
 *
 * The URL carries a registration id, a provider id, and the params of a `/search` link. The page
 * reads that registration from the tab that sent it, loads its provider, and shows the recorded name
 * and contact. A reload keeps a stored record. A shared link shows no name and no contact.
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
import { readRegistration, type SavedRegistration } from '../lib/registrationStore';

/**
 * Registers the route for `/confirmation`.
 *
 * `validateSearch` runs {@link parseConfirmationSearchParams}. The page component is
 * {@link ConfirmationPage}.
 */
export const Route = createFileRoute('/confirmation')({
  validateSearch: (search) => parseConfirmationSearchParams(search),
  component: ConfirmationPage,
});

/**
 * Holds the search params of `/confirmation`.
 *
 * The router coerces a numeric-looking value to a number, so each id is a `string` or a `number`.
 * `registration` is the registration id. `location` is the provider id. The `SearchParams` keys lead
 * back to a `/search` list.
 */
export interface ConfirmationSearchParams extends SearchParams {
  registration?: string | number;
  location?: string | number;
}

/**
 * Keeps each id that has an id shape and drops every other value.
 *
 * @param raw - The search object from the router.
 * @returns A new object with `registration` and `location`. A key holds its value when the value
 *   is a `string` (including `''`) or an integer `number`. Any other value gives `undefined`. The
 *   four `/search` params join it when `checkSearchParams` accepts them.
 *
 * @example
 * parseConfirmationSearchParams({ registration: '3', location: 24 });
 * // { registration: '3', location: 24 }
 * parseConfirmationSearchParams({ registration: 2.5, location: true });
 * // { registration: undefined, location: undefined }
 */
export function parseConfirmationSearchParams(
  raw: Record<string, unknown>,
): ConfirmationSearchParams {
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

/** Holds the result of {@link checkConfirmationParams}: the numeric ids, or the list of problems. */
export type ConfirmationCheck =
  | { valid: true; params: { registrationId: number; locationId: LocationId } }
  | { valid: false; problems: string[] };

/**
 * Converts both ids to positive whole numbers, or lists what is wrong.
 *
 * @param search - The parsed search params.
 * @returns `{ valid: true, params: { registrationId, locationId } }` when both ids convert.
 *   Otherwise `{ valid: false, problems }`, where `problems` holds one sentence for each bad id,
 *   the registration first.
 * @remarks
 * 1. A `number` stays as it is. Any other value goes through `Number(value)`.
 * 2. An id is valid when it is defined and converts to an integer above 0. The text `''`
 *    converts to 0, so the id is bad.
 * 3. The check runs on the registration, then on the provider. Both problems are collected before
 *    the function returns.
 *
 * @example
 * checkConfirmationParams({ registration: '3', location: 24 });
 * // { valid: true, params: { registrationId: 3, locationId: 24 } }
 * checkConfirmationParams({ registration: '3.0', location: '1e1' });
 * // { valid: true, params: { registrationId: 3, locationId: 10 } }
 * checkConfirmationParams({});
 * // { valid: false, problems: ['Registration is missing or not a valid number.',
 * //   'Provider is missing or not valid.'] }
 */
export function checkConfirmationParams(search: ConfirmationSearchParams): ConfirmationCheck {
  const problems: string[] = [];
  const toId = (value: string | number | undefined, label: string): number | null => {
    const id = typeof value === 'number' ? value : Number(value);
    if (value === undefined || !Number.isInteger(id) || id <= 0) {
      problems.push(`${label} is missing or not a valid number.`);
      return null;
    }
    return id;
  };
  const registrationId = toId(search.registration, 'Registration');
  // The router reads an id made only of digits as a number.
  const locationId = search.location === undefined ? undefined : String(search.location);
  if (!isLocationId(locationId)) problems.push('Provider is missing or not valid.');
  if (registrationId === null || !isLocationId(locationId)) {
    return { valid: false, problems };
  }
  return { valid: true, params: { registrationId, locationId } };
}

/** Tracks the load progress of the registration. `found` carries the registration and its
 * provider data. */
type LoadState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'load-error' }
  | { status: 'found'; registration: SavedRegistration; providerName: string; providerPhone?: string };

/**
 * Renders the confirmation for one registration with one provider.
 *
 * @remarks
 * 1. The page reads the search params and runs {@link checkConfirmationParams}.
 * 2. For valid ids, an effect reads the record with `readRegistration`. A missing record sets
 *    `not-found`.
 * 3. A record triggers `getLocation(locationId)`, and the state becomes `found` with the provider
 *    name and phone.
 * 4. A rejection sets `load-error`. A flag set at effect cleanup drops the result of a request that
 *    finished after the ids changed. Try again repeats steps 2 and 3 in the same page, so a record
 *    held in memory stays.
 * 5. The render picks one view in this order: invalid ids, `loading`, `not-found`, `load-error`,
 *    then the registration record.
 * 6. The context in the record picks the last actions of the record view: Back to results goes to
 *    the `/search` list or to `/results`. A registration from a listing alone gets Back to start.
 *
 * The page words a registration as a request that the provider confirms by phone.
 */
function ConfirmationPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const check = checkConfirmationParams(search);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // Try again raises the count, which runs the effect again.
  const [attempt, setAttempt] = useState(0);

  // Steps 2 to 4 of the component contract. The effect depends on the serialized search params and
  // the attempt count.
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
      .catch(() => {
        if (!cancelled) setState({ status: 'load-error' });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(search), attempt]);

  // Holds the `/search` params, or `{}` for a visitor who came another way.
  const link = searchContext(search);
  // Back target: the provider page for valid ids, the first decision step otherwise.
  const backToProvider = () =>
    check.valid
      ? void navigate({
          to: '/options/$optionId',
          params: { optionId: `location-${check.params.locationId}` },
          search: link,
        })
      : void navigate({ to: '/decision/goal' });

  // Step 5, view 1: invalid ids list each problem and offer links out of the page.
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

  // Views 2 to 4: the load state decides between the loading notice, the not-found notice, and
  // the load-error notice with a retry action.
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
          <p>We could not load the registration right now. Your request is still recorded.</p>
          <div className="decision-actions decision-actions--centered">
            <button className="decision-button" type="button" onClick={backToProvider}>
              Back to provider
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  // View 5: the found registration. `View repair form` carries the registration id, the provider
  // id, and the `/search` params to `/repair-form`.
  const { registration, providerName, providerPhone } = state;
  // Names where the registration came from: a search link, a journey, or the listing alone.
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
        {/* A listing alone has no result list, so one button leads to the start. */}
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
