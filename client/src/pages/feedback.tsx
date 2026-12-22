/**
 * Collects a report about a listing or about the tool, at `/feedback`.
 *
 * One form serves two kinds of report: `provider` reports a listing and `tool` reports a page of
 * the tool. The form asks for a category, a message, an optional email address, and an optional
 * reference code. The page posts each report through `submitFeedback`.
 */
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { StickyActionBar } from '../decision';
import { ApiError, getLocation, isServiceMissing, submitFeedback, type FeedbackKind } from '../lib/api';
import './Feedback.css';

/**
 * Registers the route for `/feedback`.
 *
 * `validateSearch` runs {@link parseFeedbackSearchParams}. The page component is
 * {@link FeedbackPage}.
 */
export const Route = createFileRoute('/feedback')({
  validateSearch: (search) => parseFeedbackSearchParams(search),
  component: FeedbackPage,
});

/**
 * Holds the search params of `/feedback`.
 *
 * `kind` picks the form. `location` is the listing id for a `provider` report. `page` is the page
 * that a `tool` report came from. The router coerces a numeric-looking value to a number, so
 * `location` is a `string` or a `number`.
 */
export interface FeedbackSearchParams {
  kind?: FeedbackKind;
  location?: string | number;
  page?: string;
}

/**
 * Keeps the three params that have the right shape and drops every other value.
 *
 * @param raw - The search object from the router.
 * @returns A new object with `kind`, `location`, and `page`. `kind` is `'provider'` or `'tool'`,
 *   else `undefined`. `location` is a `string` or an integer `number`, else `undefined`. `page` is
 *   a `string` that has a character other than whitespace, else `undefined`. `page` keeps its
 *   original spacing.
 *
 * @example
 * parseFeedbackSearchParams({ kind: 'provider', location: '24', page: '/explore' });
 * // { kind: 'provider', location: '24', page: '/explore' }
 * parseFeedbackSearchParams({ kind: 'x', location: 1.5, page: '  ' });
 * // { kind: undefined, location: undefined, page: undefined }
 */
export function parseFeedbackSearchParams(
  raw: Record<string, unknown>,
): FeedbackSearchParams {
  const kind = raw.kind === 'provider' || raw.kind === 'tool' ? raw.kind : undefined;
  const location =
    typeof raw.location === 'string' || (typeof raw.location === 'number' && Number.isInteger(raw.location))
      ? raw.location
      : undefined;
  const page = typeof raw.page === 'string' && raw.page.trim() !== '' ? raw.page : undefined;
  return { kind, location, page };
}

/** Lists the category choices of a `provider` report. The `value` goes to the server as `category`. */
const PROVIDER_CATEGORIES = [
  { value: 'wrong-hours', label: 'The hours are wrong' },
  { value: 'wrong-address', label: 'The address is wrong' },
  { value: 'wrong-services', label: 'The services listed are wrong' },
  { value: 'closed', label: 'This place is closed' },
  { value: 'other', label: 'Something else is wrong' },
] as const;

/** Lists the category choices of a `tool` report. The `value` goes to the server as `category`. */
const TOOL_CATEGORIES = [
  { value: 'page-not-working', label: 'A page does not work' },
  { value: 'hard-to-use', label: 'Something is hard to use' },
  { value: 'wrong-information', label: 'The information is wrong' },
  { value: 'other', label: 'Something else is wrong' },
] as const;

/**
 * Checks the shape of an email address.
 *
 * @param value - The text to check. The function reads it as given, so surrounding spaces count.
 * @returns `true` when the first `@` follows at least one character and the text after that `@`
 *   has a `.` at a middle position. Otherwise `false`. The check looks at the first `.` of that
 *   text, and a middle position is any position except the first and the last.
 *
 * @example
 * looksLikeEmail('a@b.co'); // true
 * looksLikeEmail('a@b.'); // false
 * looksLikeEmail('a@.co'); // false
 * looksLikeEmail('@b.co'); // false
 * looksLikeEmail('a@@b.co'); // true
 */
export function looksLikeEmail(value: string): boolean {
  const at = value.indexOf('@');
  if (at <= 0) return false;
  const domain = value.slice(at + 1);
  return domain.includes('.') && domain.indexOf('.') > 0 && domain.indexOf('.') < domain.length - 1;
}

/** Tracks the load progress of the listing name. A `tool` report starts at `ready` with an empty name. */
type LoadState =
  | { status: 'loading' }
  | { status: 'load-error' }
  | { status: 'ready'; providerName: string };

/**
 * Renders the feedback form, the confirmation of a sent report, or the listing-not-found view.
 *
 * @remarks
 * 1. The kind is `search.kind`, or `tool` when absent. The listing id is `search.location` as a
 *    number. A `tool` report is always valid. A `provider` report is valid when the id is a whole
 *    number above 0.
 * 2. A `provider` report starts in `loading`, and an effect calls `getLocation(locationId)` to
 *    read the listing name. A failure sets `load-error`.
 * 3. The submit handler validates the fields (see `handleSubmit`), then posts the report.
 * 4. The render picks one view in this order.
 *    - The not-found view, for a `provider` report with an invalid id or a `load-error`.
 *    - The confirmation, once `reportId` is set.
 *    - The form.
 *
 * Each `provider` report carries `location_id`. Each `tool` report carries `source_page` when
 * `search.page` has a value.
 */
function FeedbackPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const kind: FeedbackKind = search.kind ?? 'tool';
  const locationId =
    typeof search.location === 'number'
      ? search.location
      : search.location !== undefined
        ? Number(search.location)
        : undefined;
  const locationValid =
    kind === 'tool' || (locationId !== undefined && Number.isInteger(locationId) && locationId > 0);

  const [load, setLoad] = useState<LoadState>(
    kind === 'provider' ? { status: 'loading' } : { status: 'ready', providerName: '' },
  );
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  // The optional reference code from an earlier failed request. It goes to the server as
  // `request_id`.
  const [requestId, setRequestId] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<number | null>(null);

  useEffect(() => {
    if (kind !== 'provider' || !locationValid || locationId === undefined) return;
    let cancelled = false;
    setLoad({ status: 'loading' });
    getLocation(locationId)
      .then((location) => {
        if (!cancelled) setLoad({ status: 'ready', providerName: location.name });
      })
      .catch(() => {
        if (!cancelled) setLoad({ status: 'load-error' });
      });
    return () => {
      cancelled = true;
    };
  }, [kind, locationId, locationValid]);

  // Switching the kind clears the category and every error message, keeps the typed text, and
  // navigates to `/feedback`. A `provider` target keeps `location` and `page`. A `tool` target
  // keeps `page`.
  const switchKind = (next: FeedbackKind) => {
    setCategory('');
    setCategoryError('');
    setMessageError('');
    setEmailError('');
    setSubmitError('');
    setReportId(null);
    void navigate({
      to: '/feedback',
      search: next === 'provider' ? { kind: next, location: search.location, page: search.page } : { kind: next, page: search.page },
    });
  };

  // Send another report: every field, every error message, and the report number return to their
  // starting values.
  const resetForm = () => {
    setCategory('');
    setMessage('');
    setContactEmail('');
    setRequestId('');
    setCategoryError('');
    setMessageError('');
    setEmailError('');
    setSubmitError('');
    setReportId(null);
  };

  // Submit sequence:
  // 1. Validate every field, so one pass shows every error. The rules: a category is chosen, the
  //    trimmed message has 1 to 2000 characters, and a non-blank email passes `looksLikeEmail`.
  //    Each rule sets its own message, or clears it.
  // 2. Stop when any rule failed, or when a `provider` report has no listing id.
  // 3. Post the report with the trimmed text, and store the returned report number.
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    let ok = true;
    if (!category) {
      setCategoryError('Choose what your feedback is about.');
      ok = false;
    } else {
      setCategoryError('');
    }
    if (!message.trim()) {
      setMessageError('Tell us what is wrong.');
      ok = false;
    } else if (message.trim().length > 2000) {
      setMessageError('Keep your message under 2,000 characters.');
      ok = false;
    } else {
      setMessageError('');
    }
    if (contactEmail.trim() !== '' && !looksLikeEmail(contactEmail.trim())) {
      setEmailError('Enter an email address, or leave the field blank.');
      ok = false;
    } else {
      setEmailError('');
    }
    // Step 2: stop on a failed rule, or on a `provider` report without a listing id.
    if (!ok) return;
    if (kind === 'provider' && locationId === undefined) return;
    // Step 3: post the report and store the returned report number.
    setSending(true);
    setSubmitError('');
    try {
      const record = await submitFeedback({
        kind,
        ...(kind === 'provider' ? { location_id: locationId } : {}),
        ...(kind === 'tool' && search.page ? { source_page: search.page } : {}),
        category,
        message: message.trim(),
        ...(contactEmail.trim() ? { contact_email: contactEmail.trim() } : {}),
        ...(requestId.trim() ? { request_id: requestId.trim() } : {}),
      });
      setReportId(record.id);
    } catch (err) {
      // `fetchJSON` sets the error message to the server's message when the response body has one,
      // and to `API <status>: ...` otherwise. The form shows any non-empty message that does not
      // start with `API `. A missing route, or a 422 from a server with another report body, gets
      // the service sentence. Every other case gets a retry line.
      const text = err instanceof Error ? err.message : '';
      const refused = isServiceMissing(err) || (err instanceof ApiError && err.status === 422);
      if (text !== '' && !text.startsWith('API ')) setSubmitError(text);
      else if (refused)
        setSubmitError('This server does not accept feedback reports yet. Your text stays in the form.');
      else setSubmitError('We could not send your feedback. Try again.');
    } finally {
      setSending(false);
    }
  };

  // View 1: a `provider` report with an invalid listing id, or a listing that failed to load,
  // links to Explore and to the `tool` form.
  if (kind === 'provider' && (!locationValid || load.status === 'load-error')) {
    return (
      <div className="feedback-page">
        <Link to="/explore" className="feedback-page__back">
          ← Back to Explore
        </Link>
        <p className="journey-eyebrow">Give feedback</p>
        <h1>We could not find that listing</h1>
        <p>The listing this report was about is missing or no longer listed.</p>
        <p>
          <Link to="/explore" className="feedback-page__link">
            Find the listing on Explore
          </Link>{' '}
          and report the problem from there, or{' '}
          <Link to="/feedback" search={{ kind: 'tool' }} className="feedback-page__link">
            report a problem with the tool
          </Link>{' '}
          instead.
        </p>
      </div>
    );
  }

  // View 2: the confirmation shows the report number, with a link to Explore and a reset button.
  if (reportId !== null) {
    return (
      <div className="feedback-page">
        <div className="feedback-confirmation" role="status">
          <h1>Thanks — your feedback is in.</h1>
          <p>Your report number is #{reportId}.</p>
          <p>
            We read every report. We use reports to fix listings and improve the tool. We do not
            reply to reports.
          </p>
          <div className="feedback-confirmation__actions">
            <Link to="/explore" className="btn btn-primary">
              Back to Explore
            </Link>
            <button type="button" className="btn" onClick={resetForm}>
              Send another report
            </button>
          </div>
        </div>
      </div>
    );
  }

  // View 3: the form. The category list follows the kind.
  const categories = kind === 'provider' ? PROVIDER_CATEGORIES : TOOL_CATEGORIES;
  const providerName = load.status === 'ready' ? load.providerName : '';

  return (
    <div className="feedback-page feedback-page--has-bar">
      <Link to="/explore" className="feedback-page__back">
        ← Back to Explore
      </Link>
      <p className="journey-eyebrow">Give feedback</p>
      <h1>{kind === 'provider' ? 'Report a problem with this listing' : 'Report a problem with the tool'}</h1>
      {kind === 'provider' && load.status === 'loading' && <p>Loading the listing…</p>}
      {kind === 'provider' && providerName && (
        <p className="feedback-page__context">
          Listing: <strong>{providerName}</strong>
        </p>
      )}
      {kind === 'tool' && search.page && (
        <p className="feedback-page__context">
          Page: <strong>{search.page}</strong>
        </p>
      )}
      <p>
        Tell us what is wrong. Feedback is anonymous — you do not need an account, and we do not
        ask for your name.
      </p>

      <div className="feedback-kind-switch" role="group" aria-label="What is your feedback about?">
        <button
          type="button"
          className={kind === 'provider' ? 'feedback-kind-switch__button feedback-kind-switch__button--active' : 'feedback-kind-switch__button'}
          aria-pressed={kind === 'provider'}
          onClick={() => switchKind('provider')}
        >
          About a listing
        </button>
        <button
          type="button"
          className={kind === 'tool' ? 'feedback-kind-switch__button feedback-kind-switch__button--active' : 'feedback-kind-switch__button'}
          aria-pressed={kind === 'tool'}
          onClick={() => switchKind('tool')}
        >
          About this tool
        </button>
      </div>
      {kind === 'provider' && !search.location && (
        <p className="feedback-page__hint" role="note">
          To report a listing, open the listing on Explore and use the “Report a problem with this
          listing” link there.
        </p>
      )}

      <form className="feedback-form" onSubmit={handleSubmit} noValidate>
        <div className="feedback-form__field">
          <label htmlFor="feedback-category">What is wrong?</label>
          <select
            id="feedback-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-invalid={categoryError !== ''}
            aria-describedby={categoryError ? 'feedback-category-error' : undefined}
            disabled={kind === 'provider' && !search.location}
          >
            <option value="">Choose one</option>
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {categoryError && (
            <p className="feedback-form__error" id="feedback-category-error" role="alert">
              {categoryError}
            </p>
          )}
        </div>

        <div className="feedback-form__field">
          <label htmlFor="feedback-message">Tell us what is wrong</label>
          <textarea
            id="feedback-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={5}
            maxLength={2000}
            aria-invalid={messageError !== ''}
            aria-describedby={messageError ? 'feedback-message-error' : undefined}
            disabled={kind === 'provider' && !search.location}
          />
          {messageError && (
            <p className="feedback-form__error" id="feedback-message-error" role="alert">
              {messageError}
            </p>
          )}
        </div>

        <div className="feedback-form__field">
          <label htmlFor="feedback-email">Email address (optional)</label>
          <input
            id="feedback-email"
            type="email"
            value={contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
            placeholder="Only if you want a reply"
            aria-invalid={emailError !== ''}
            aria-describedby={emailError ? 'feedback-email-error' : 'feedback-email-hint'}
            disabled={kind === 'provider' && !search.location}
          />
          <p className="feedback-form__hint" id="feedback-email-hint">
            Leave this blank to stay anonymous. We only use this address to reply about your report.
          </p>
          {emailError && (
            <p className="feedback-form__error" id="feedback-email-error" role="alert">
              {emailError}
            </p>
          )}
        </div>

        <div className="feedback-form__field">
          <label htmlFor="feedback-reference">Reference code (optional)</label>
          <input
            id="feedback-reference"
            type="text"
            value={requestId}
            onChange={(event) => setRequestId(event.target.value)}
            placeholder="Shown when something goes wrong"
            autoComplete="off"
            disabled={kind === 'provider' && !search.location}
          />
          <p className="feedback-form__hint">
            If a page showed a reference code when something went wrong, paste it here. It helps
            us find the problem.
          </p>
        </div>

        {submitError && (
          <p className="feedback-form__error" role="alert">
            {submitError}
          </p>
        )}

        {/* The submit button sits in the sticky action bar, inside the form, so it submits the form.
            The button is disabled while a send is in flight, and for a `provider` report that has
            no `location` param. */}
        <StickyActionBar ariaLabel="Send feedback">
          <button
            type="submit"
            className="btn btn-primary feedback-form__submit"
            disabled={sending || (kind === 'provider' && !search.location)}
          >
            {sending ? 'Sending…' : 'Send feedback'}
          </button>
        </StickyActionBar>
      </form>
    </div>
  );
}
