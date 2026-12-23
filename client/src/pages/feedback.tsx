/**
 * @fileoverview feedback.tsx
 *
 * The page where visitors tell us what is wrong, either with a place or with the site itself.
 *
 * Our data comes from many sources and goes out of date. The people who stood in front of a
 * closed door are the best ones to tell us.
 */

import { isLocationId } from '../lib/types';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { StickyActionBar } from '../decision';
import { ApiError, getLocation, isServiceMissing, submitFeedback, type FeedbackKind } from '../lib/api';
import { withReference } from '../lib/errors/errorCatalog';
import './Feedback.css';

/** Puts this page at `/feedback` and reads its address. */
export const Route = createFileRoute('/feedback')({
  validateSearch: (search) => parseFeedbackSearchParams(search),
  component: FeedbackPage,
});

/** What the address says about where the visitor came from. */
export interface FeedbackSearchParams {
  /** What the feedback is about: a place (`provider`) or the site (`tool`). */
  kind?: FeedbackKind;
  /** The place, when it is about one. */
  location?: string | number;
  /** The page they came from, when it is about the site. */
  page?: string;
}

/** Picks those out of the address, and leaves out anything that makes no sense. */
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

/** What can be wrong with a place. */
const PROVIDER_CATEGORIES = [
  { value: 'wrong-hours', label: 'The hours are wrong' },
  { value: 'wrong-address', label: 'The address is wrong' },
  { value: 'wrong-services', label: 'The services listed are wrong' },
  { value: 'closed', label: 'This place is closed' },
  { value: 'other', label: 'Something else is wrong' },
] as const;

/** What can be wrong with the site. */
const TOOL_CATEGORIES = [
  { value: 'page-not-working', label: 'A page does not work' },
  { value: 'hard-to-use', label: 'Something is hard to use' },
  { value: 'wrong-information', label: 'The information is wrong' },
  { value: 'other', label: 'Something else is wrong' },
] as const;

/**
 * Says whether something could be an email address. It only catches slips of the finger.
 * Whether the address really exists shows when someone writes to it.
 */
export function looksLikeEmail(value: string): boolean {
  const at = value.indexOf('@');
  if (at <= 0) return false;
  const domain = value.slice(at + 1);
  return domain.includes('.') && domain.indexOf('.') > 0 && domain.indexOf('.') < domain.length - 1;
}

/** Whether we know the name of the place yet. */
type LoadState =
  | { status: 'loading' }
  | { status: 'load-error' }
  | { status: 'ready'; providerName: string };

/** Draws the form, and the thank-you afterwards. */
function FeedbackPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const kind: FeedbackKind = search.kind ?? 'tool';
  // The router turns a name tag made of digits into a number. This turns it back into text.
  const locationId = search.location === undefined ? undefined : String(search.location);
  const locationValid = kind === 'tool' || isLocationId(locationId);

  const [load, setLoad] = useState<LoadState>(
    kind === 'provider' ? { status: 'loading' } : { status: 'ready', providerName: '' },
  );
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  // The number a visitor got with an earlier problem. It helps us find out what happened.
  const [requestId, setRequestId] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<number | null>(null);

  /** Gets the name of the place, so the form can say which one it is about. */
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

  /**
   * Switches between "about a place" and "about the site". The message stays, since people
   * often notice halfway that they picked the wrong one.
   */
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

  /** Empties the form for another message. */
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

  /**
   * Checks the form, says what to fix, and sends it. Every problem shows up at once, next to
   * its field.
   */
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
    // Something is missing, or we do not know which place this is about.
    if (!ok) return;
    if (kind === 'provider' && locationId === undefined) return;
    // Send it, and remember the number of the report for the thank-you page.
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
      // Show the server's own explanation when there is one. A message that starts with `API`
      // is meant for developers, so visitors get a friendlier sentence instead.
      const text = err instanceof Error ? err.message : '';
      const refused = isServiceMissing(err) || (err instanceof ApiError && err.status === 422);
      if (text !== '' && !text.startsWith('API ')) setSubmitError(text);
      else if (refused)
        setSubmitError('This server does not accept feedback reports yet. Your text stays in the form.');
      else setSubmitError(withReference('We could not send your feedback. Try again.', err));
    } finally {
      setSending(false);
    }
  };

  // We do not know which place this is about. Offer a way back and the form about the site.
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

  // Say thank you, with the number of the report.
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

  // The form. What can be wrong depends on what the feedback is about.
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

        {/* The button stays gray while the message is on its way, so it is not sent twice. */}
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
