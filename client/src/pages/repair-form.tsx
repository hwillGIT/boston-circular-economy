/**
 * @fileoverview repair-form.tsx
 *
 * The form that describes a broken item: what it is, what is wrong with it, and what was
 * already tried.
 *
 * It ends in one of two ways. A clinic that works with this site gets the request right away,
 * and the visitor gets a tracking code. For every other place the form makes a note that the
 * visitor can print or copy and take along.
 */

import { isLocationId, type LocationId } from '../lib/types';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import {
  ChoiceCards,
  DecisionEmptyState,
  DecisionLayout,
  parseSearchParams,
  searchContext,
  StickyActionBar,
  useJourneyState,
  type SearchParams,
} from '../decision';
import { providerContext } from '../decision/providerDetail';
import { findClinic, getLocation, refusalReason, submitRepairRequest, type Clinic } from '../lib/api';
import { mapBrowserErrorToCatalog, withReference } from '../lib/errors/errorCatalog';
import { readRegistration } from '../lib/registrationStore';

/** Puts this page at `/repair-form` and reads its address. */
export const Route = createFileRoute('/repair-form')({
  validateSearch: (search) => parseRepairFormSearchParams(search),
  component: RepairFormPage,
});

/** What the address says: the place, and the sign-up if there was one. */
export interface RepairFormSearchParams extends SearchParams {
  /** The number of the sign-up. A visitor can also come here without one. */
  registration?: string | number;
  /** The name tag of the place. */
  location?: string | number;
}

/** Picks those out of the address without judging them. */
export function parseRepairFormSearchParams(
  raw: Record<string, unknown>,
): RepairFormSearchParams {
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

/** What a Massachusetts ZIP code looks like. */
const ZIP_CODE = /^0(1\d|2[0-7])\d{2}$/;

/** The verdict on the address: good, or a list of what is wrong with it. */
export type RepairFormCheck =
  | { valid: true; params: { registrationId?: number; locationId: LocationId } }
  | { valid: false; problems: string[] };

/**
 * Checks the address. The place has to be there. The sign-up may be missing, but it may not be
 * nonsense.
 */
export function checkRepairFormParams(search: RepairFormSearchParams): RepairFormCheck {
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
  // The router turns a name tag made of digits into a number. This turns it back into text.
  const locationId = search.location === undefined ? undefined : String(search.location);
  if (!isLocationId(locationId)) problems.push('Provider is missing or not valid.');
  let registrationId: number | undefined;
  let registrationBad = false;
  if (search.registration !== undefined) {
    const id = toId(search.registration, 'Registration');
    if (id !== null) registrationId = id;
    else registrationBad = true;
  }
  if (!isLocationId(locationId) || registrationBad) {
    return { valid: false, problems };
  }
  return { valid: true, params: { registrationId, locationId } };
}

/** Everything that can appear on the note. */
export interface RepairNoteDetails {
  /** The name of the place. */
  provider: string;
  /** What it is. */
  item: string;
  /** What is wrong with it. */
  problem: string;
  /** Whether someone already tried to fix it. */
  tried?: 'yes' | 'no';
  /** What they tried. */
  triedDetail?: string;
  /** The brand. */
  brand?: string;
  /** The model. */
  model?: string;
  /** The year it was bought. */
  year?: string;
  /** The visitor's first name. */
  firstName: string;
  /** The visitor's last name. */
  lastName: string;
  /** The visitor's email address. */
  email: string;
  /** The visitor's phone number. */
  phone?: string;
}

/**
 * Writes the note, one fact on each line. Questions without an answer are left out, so the
 * volunteer reads only what is known.
 */
export function buildRepairNote(details: RepairNoteDetails): string {
  const lines = [
    `Repair note — ${details.provider}`,
    `Item: ${details.item}`,
    `What is wrong: ${details.problem}`,
  ];
  if (details.tried === 'yes') {
    const tried = details.triedDetail?.trim();
    lines.push(tried ? `Tried to fix it before: Yes — ${tried}` : 'Tried to fix it before: Yes');
  } else if (details.tried === 'no') {
    lines.push('Tried to fix it before: No');
  }
  if (details.brand?.trim()) lines.push(`Brand: ${details.brand.trim()}`);
  if (details.model?.trim()) lines.push(`Model: ${details.model.trim()}`);
  if (details.year) lines.push(`Year bought: ${details.year}`);
  const name = `${details.firstName.trim()} ${details.lastName.trim()}`.trim();
  if (name) lines.push(`Name: ${name}`);
  if (details.email.trim()) lines.push(`Email: ${details.email.trim()}`);
  if (details.phone?.trim()) lines.push(`Phone: ${details.phone.trim()}`);
  lines.push('', `Bring this note with you to ${details.provider}.`);
  return lines.join('\n');
}

/**
 * Splits a full name into a first and a last name. Everything after the first word counts as
 * the last name. The visitor can still correct it.
 */
export function splitRegistrationName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
}

/** Decides whether the contact from the sign-up goes into the email box or the phone box. */
export function splitRegistrationContact(contact: string): { email: string; phone: string } {
  const trimmed = contact.trim();
  return trimmed.includes('@') ? { email: trimmed, phone: '' } : { email: '', phone: trimmed };
}

/** Where the visitor is: page one, two, or three of the form, or the finished note. */
type FormStep = 1 | 2 | 3 | 'note';

/** Whether we know the name and phone number of the place yet. */
type LoadState =
  | { status: 'loading' }
  | { status: 'load-error'; error: unknown }
  | { status: 'ready'; providerName: string; providerPhone?: string };

/** The names of the three pages. */
const STEP_LABELS = ['Your item', 'About you', 'Agreement'] as const;

/** The years to choose from, newest first, with "I don't know" at the end. */
function yearOptions(): string[] {
  const current = new Date().getFullYear();
  const years: string[] = [];
  for (let year = current; year >= 1950; year -= 1) years.push(String(year));
  years.push("I don't know");
  return years;
}

/**
 * Draws the form, one page at a time, and the note at the end.
 *
 * What the visitor already told us is filled in, so nobody has to type it twice.
 */
function RepairFormPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const check = checkRepairFormParams(search);
  const journey = useJourneyState();
  /**
   * Finds the item the visitor told us about earlier.
   *
   * A sign-up remembers its own item. The notepad may be about something else by now, so the
   * sign-up wins.
   */
  const startingItem = () => {
    if (!check.valid || check.params.registrationId === undefined) {
      return providerContext(search, journey).kind === 'journey' ? journey.items[0] : undefined;
    }
    const { registrationId, locationId } = check.params;
    const context = readRegistration(registrationId, locationId)?.context;
    return context?.kind === 'journey' ? context.item : undefined;
  };
  const firstItem = startingItem();

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [step, setStep] = useState<FormStep>(1);
  // Goes up by one with every "Try again", which loads everything once more.
  const [attempt, setAttempt] = useState(0);

  // Page one: the item.
  const [item, setItem] = useState(firstItem?.type ?? '');
  const [problem, setProblem] = useState('');
  const [tried, setTried] = useState<'' | 'yes' | 'no'>('');
  const [triedDetail, setTriedDetail] = useState('');
  const [brand, setBrand] = useState(firstItem?.brand ?? '');
  const [model, setModel] = useState(firstItem?.model ?? '');
  const [year, setYear] = useState('');

  // Page two: the visitor. A sign-up fills in what it knows.
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // A finished repair counts for this neighborhood.
  const [zipcode, setZipcode] = useState(() => {
    const known = String(search.zipcode ?? journey.locationInput).trim();
    return ZIP_CODE.test(known) ? known : '';
  });

  // Page three: what the visitor agrees to.
  const [waiver, setWaiver] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [waiverError, setWaiverError] = useState(false);

  // Set when this place takes requests through our site. Then the form sends one. Otherwise it
  // ends with the note.
  const [clinic, setClinic] = useState<Clinic>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const submission = useRef<{ id?: string; content: string }>(undefined);

  // Shows "Copied" for three seconds.
  const [copied, setCopied] = useState(false);

  /**
   * Gets the place, finds out whether it takes requests through this site, and fills in the
   * name from the sign-up.
   */
  useEffect(() => {
    if (!check.valid) return;
    const { registrationId, locationId } = check.params;
    let cancelled = false;
    /** Does those things one after another. */
    const load = async () => {
      try {
        const [location, foundClinic] = await Promise.all([
          getLocation(locationId),
          findClinic(locationId),
        ]);
        if (cancelled) return;
        setClinic(foundClinic);
        const registration =
          registrationId === undefined ? undefined : readRegistration(registrationId, locationId);
        if (registration) {
          const names = splitRegistrationName(registration.name);
          const contact = splitRegistrationContact(registration.contact);
          setFirstName(names.firstName);
          setLastName(names.lastName);
          setEmail(contact.email);
          setPhone(contact.phone);
        }
        // Without a sign-up, the visitor fills in their name themselves.
        setState({ status: 'ready', providerName: location.name, providerPhone: location.phone });
      } catch (error) {
        if (!cancelled) setState({ status: 'load-error', error });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(search), attempt]);

  /** Goes back to the confirmation page, or to the first question when the address was no good. */
  const backToConfirmation = () =>
    check.valid
      ? void navigate({
          to: '/confirmation',
          search: {
            ...(check.params.registrationId !== undefined
              ? { registration: check.params.registrationId }
              : {}),
            location: check.params.locationId,
            ...searchContext(search),
          },
        })
      : void navigate({ to: '/decision/goal' });

  // What is still missing on each page, in words. It shows next to the gray button.
  const step1Ready = item.trim().length > 0 && problem.trim().length > 0;
  const step1Reason = !item.trim()
    ? 'Enter your item first.'
    : !problem.trim()
      ? 'Describe what is wrong with it first.'
      : '';
  const step2Ready =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    email.trim().length > 0 &&
    (!clinic || ZIP_CODE.test(zipcode));
  const step2Reason = step2Ready
    ? ''
    : clinic
      ? 'Add your name, email, and ZIP code first.'
      : 'Add your name and email first.';

  /** Collects what was typed into the shape that the note needs. */
  const noteDetails = (): RepairNoteDetails => ({
    provider: state.status === 'ready' ? state.providerName : 'your provider',
    item: item.trim(),
    problem: problem.trim(),
    tried: tried === '' ? undefined : tried,
    triedDetail,
    brand,
    model,
    year: year === '' ? undefined : year,
    firstName,
    lastName,
    email,
    phone,
  });

  const noteText = buildRepairNote(noteDetails());

  /**
   * Copies the note, so it can be pasted into a message. Older browsers need a detour, which
   * comes second.
   */
  async function copyNote() {
    try {
      await navigator.clipboard.writeText(noteText);
      setCopied(true);
    } catch {
      // The browser said no, so copy the old way: put the text in a hidden box, select it, and
      // copy that.
      const area = document.createElement('textarea');
      area.value = noteText;
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        setCopied(true);
      } catch {
        setCopied(false);
      }
      document.body.removeChild(area);
    }
    window.setTimeout(() => setCopied(false), 3000);
  }

  /**
   * Sends the request to the clinic and opens its tracking page.
   *
   * The connection can drop after the clinic got the request and before we hear back. Each
   * request therefore carries a number that stays the same when the visitor tries again. The
   * server recognizes it and does not save the request twice.
   */
  async function sendRequest(to: Clinic) {
    setSending(true);
    setSendError('');
    try {
      const request = {
        clinic_id: to.location_id,
        zipcode,
        item: item.trim(),
        problem: problem.trim(),
        already_tried: tried === 'yes' ? triedDetail.trim() || 'Yes' : null,
        brand: brand.trim() || null,
        model: model.trim() || null,
        year_bought: year === '' ? null : Number(year),
        photos_allowed: photos,
        waiver_accepted: true as const,
        name: `${firstName.trim()} ${lastName.trim()}`,
        email: email.trim(),
        phone: phone.trim() || null,
      };
      // The same request keeps its number. A changed one gets a new number, because it is a new
      // request.
      const content = JSON.stringify(request);
      if (submission.current?.content !== content) {
        submission.current = {
          id: 'randomUUID' in crypto ? crypto.randomUUID() : undefined,
          content,
        };
      }
      const sent = await submitRepairRequest({ ...request, submission_id: submission.current.id });
      void navigate({ to: '/track/$code', params: { code: sent.tracking_code } });
    } catch (error) {
      setSendError(
        refusalReason(error) ??
          withReference(`Your request was not sent. ${mapBrowserErrorToCatalog(error).message}`, error),
      );
      setSending(false);
    }
  }

  // The address does not work. Say what is wrong and where to go instead.
  if (!check.valid) {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={() => void navigate({ to: '/decision/goal' })}
        backLabel="Back to decide"
      >
        <p className="decision-kicker">Repair form</p>
        <h1 className="decision-title">Repair form</h1>
        <DecisionEmptyState title="We could not open this repair form">
          <p>
            This repair-form link does not name a provider. The link may be mistyped, or it may
            have been shared without the provider.
          </p>
          <ul>
            {check.problems.map((problemText) => (
              <li key={problemText}>{problemText}</li>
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

  // Loading, or a problem with the server.
  if (state.status === 'loading') {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={backToConfirmation}
        backLabel="Back to confirmation"
      >
        <p className="decision-kicker">Repair form</p>
        <h1 className="decision-title">Repair form</h1>
        <div className="decision-loading" role="status">
          Loading your repair form…
        </div>
      </DecisionLayout>
    );
  }

  if (state.status === 'load-error') {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={backToConfirmation}
        backLabel="Back to confirmation"
      >
        <p className="decision-kicker">Repair form</p>
        <h1 className="decision-title">Repair form</h1>
        <DecisionEmptyState
          title="The repair form did not load"
          actionLabel="Try again"
          onAction={() => {
            setState({ status: 'loading' });
            setAttempt((count) => count + 1);
          }}
        >
          <p>
            {withReference(
              'We could not load the provider right now. Your answers are not lost.',
              state.error,
            )}
          </p>
          <div className="decision-actions decision-actions--centered">
            <button className="decision-button" type="button" onClick={backToConfirmation}>
              Back to confirmation
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  const { providerName, providerPhone } = state;

  // Back goes one page back.
  const onBack =
    step === 1
      ? backToConfirmation
      : step === 2
        ? () => setStep(1)
        : step === 3
          ? () => setStep(2)
          : () => setStep(3);
  const backLabel =
    step === 1 ? 'Back to confirmation' : step === 'note' ? 'Back to form' : 'Back';

  // Leave room at the bottom for the bar with the button.
  return (
    <DecisionLayout
      mainClassName={step === 'note' ? 'decision-main--wide' : 'decision-main--wide decision-main--has-bar'}
      onBack={onBack}
      backLabel={backLabel}
    >
      <p className="decision-kicker">Repair form</p>
      {step === 'note' ? (
        <>
          <h1 className="decision-title">Your repair note</h1>
          <p>
            This note is for you to take along to {providerName}. It is not sent anywhere — it
            lives on this page only.
          </p>
          <section className="repair-note" aria-label="Your repair note">
            <pre>{noteText}</pre>
          </section>
          <div className="decision-actions repair-note-actions">
            <button className="decision-button" type="button" onClick={() => void copyNote()}>
              {copied ? 'Copied' : 'Copy note'}
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => setStep(1)}
            >
              Edit
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => window.print()}
            >
              Print
            </button>
          </div>
          <div className="decision-actions">
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={backToConfirmation}
            >
              Back to confirmation
            </button>
          </div>
        </>
      ) : (
        <>
          <h1 className="decision-title">
            {step === 1
              ? 'Tell us about your item'
              : step === 2
                ? 'A little about you'
                : 'One last step'}
          </h1>
          <p className="repair-progress" aria-label={`Repair form — Step ${step} of 3`}>
            Repair form — Step {step} of 3 — {STEP_LABELS[step - 1]}
          </p>
          <div
            className="repair-progress-bar"
            role="progressbar"
            aria-valuenow={step}
            aria-valuemin={1}
            aria-valuemax={3}
            aria-label="Repair form progress"
          >
            {[1, 2, 3].map((segment) => (
              <span
                key={segment}
                className={segment <= step ? 'repair-progress-segment--filled' : ''}
              />
            ))}
          </div>
          <p>
            For {providerName}
            {providerPhone ? ` — ${providerPhone}` : ''}. Fields marked * are required.
          </p>

          {step === 1 && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (step1Ready) setStep(2);
              }}
              noValidate
            >
              <div className="repair-form-fields">
                <label htmlFor="repair-item">
                  Item *
                  <input
                    id="repair-item"
                    name="item"
                    type="text"
                    autoComplete="off"
                    value={item}
                    onChange={(event) => setItem(event.target.value)}
                  />
                </label>
                <label htmlFor="repair-problem">
                  What is wrong with it? *
                  <textarea
                    id="repair-problem"
                    name="problem"
                    rows={4}
                    value={problem}
                    onChange={(event) => setProblem(event.target.value)}
                  />
                </label>
                <fieldset className="repair-tried">
                  <legend>Have you tried to fix it before?</legend>
                  <ChoiceCards
                    choices={[
                      { id: 'yes', label: 'Yes' },
                      { id: 'no', label: 'No' },
                    ]}
                    value={tried}
                    onChange={(value) => setTried(value === 'yes' ? 'yes' : value === 'no' ? 'no' : '')}
                    ariaLabel="Have you tried to fix it before?"
                  />
                </fieldset>
                {tried === 'yes' && (
                  <label htmlFor="repair-tried-detail">
                    What did you try?
                    <textarea
                      id="repair-tried-detail"
                      name="triedDetail"
                      rows={3}
                      value={triedDetail}
                      onChange={(event) => setTriedDetail(event.target.value)}
                    />
                  </label>
                )}
                <details className="repair-more">
                  <summary>More about your item (optional)</summary>
                  <label htmlFor="repair-brand">
                    Brand / make (optional)
                    <input
                      id="repair-brand"
                      name="brand"
                      type="text"
                      autoComplete="off"
                      placeholder="Example: Levi's"
                      value={brand}
                      onChange={(event) => setBrand(event.target.value)}
                    />
                  </label>
                  <label htmlFor="repair-model">
                    Model (optional)
                    <input
                      id="repair-model"
                      name="model"
                      type="text"
                      autoComplete="off"
                      value={model}
                      onChange={(event) => setModel(event.target.value)}
                    />
                  </label>
                  <label htmlFor="repair-year">
                    Year you bought it (optional)
                    <select
                      id="repair-year"
                      name="year"
                      value={year}
                      onChange={(event) => setYear(event.target.value)}
                    >
                      <option value="">Choose a year</option>
                      {yearOptions().map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>
                </details>
              </div>
              {/* The button is part of the form, so the Enter key works too. The bar says
                  what is still missing. */}
              <StickyActionBar ariaLabel="Next" disabledReason={step1Ready ? undefined : step1Reason}>
                <button className="decision-button" type="submit" disabled={!step1Ready}>
                  Next
                </button>
              </StickyActionBar>
            </form>
          )}

          {step === 2 && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (step2Ready) setStep(3);
              }}
              noValidate
            >
              <div className="repair-form-fields">
                <label htmlFor="repair-first-name">
                  First name *
                  <input
                    id="repair-first-name"
                    name="firstName"
                    type="text"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                  />
                </label>
                <label htmlFor="repair-last-name">
                  Last name *
                  <input
                    id="repair-last-name"
                    name="lastName"
                    type="text"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                  />
                </label>
                <label htmlFor="repair-email">
                  Email *
                  <input
                    id="repair-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <label htmlFor="repair-phone">
                  Phone (optional)
                  <input
                    id="repair-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </label>
                {clinic && (
                  <label htmlFor="repair-zip">
                    ZIP code *
                    <input
                      id="repair-zip"
                      name="zipcode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={5}
                      value={zipcode}
                      onChange={(event) => setZipcode(event.target.value.trim())}
                    />
                  </label>
                )}
              </div>
              <p>
                {clinic
                  ? `Only ${clinic.name} sees your name, email, and phone number. We delete them when your request is finished, or after 180 days.`
                  : 'We use this only for your repair. We do not share it.'}
              </p>
              {/* The button is part of the form, so the Enter key works too. The bar says
                  what is still missing. */}
              <StickyActionBar ariaLabel="Next" disabledReason={step2Ready ? undefined : step2Reason}>
                <button className="decision-button" type="submit" disabled={!step2Ready}>
                  Next
                </button>
              </StickyActionBar>
            </form>
          )}

          {step === 3 && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!waiver) {
                  setWaiverError(true);
                  // The agreement is not ticked yet. Say so, and take the visitor to the box.
                  const box = document.getElementById('repair-waiver');
                  box?.scrollIntoView({ block: 'center' });
                  box?.focus({ preventScroll: true });
                  return;
                }
                setWaiverError(false);
                if (clinic) void sendRequest(clinic);
                else setStep('note');
              }}
              noValidate
            >
              <p>
                Fixit Clinic volunteers help you fix your item. You stay with your item. The
                clinic is not responsible for items that cannot be fixed or that break further
                during repair.
              </p>
              <label
                className={`repair-checkbox${waiverError ? ' repair-checkbox--error' : ''}`}
                htmlFor="repair-waiver"
              >
                <input
                  id="repair-waiver"
                  name="waiver"
                  type="checkbox"
                  checked={waiver}
                  onChange={(event) => {
                    setWaiver(event.target.checked);
                    if (event.target.checked) setWaiverError(false);
                  }}
                />
                I understand the waiver above. *
              </label>
              {waiverError && (
                <p className="registration-field-error" role="alert">
                  Tick this box to continue.
                </p>
              )}
              <p>
                Photos may be taken at the clinic. Tick the box below only if you agree to be in
                photos.
              </p>
              <label className="repair-checkbox" htmlFor="repair-photos">
                <input
                  id="repair-photos"
                  name="photos"
                  type="checkbox"
                  checked={photos}
                  onChange={(event) => setPhotos(event.target.checked)}
                />
                I agree to be in photos at the clinic.
              </label>
              {/* This button never turns gray. Pressing it too early shows what is still
                  missing. */}
              {sendError && (
                <p className="registration-field-error" role="alert">
                  {sendError}
                </p>
              )}
              <StickyActionBar ariaLabel="Submit repair form">
                <button className="decision-button" type="submit" disabled={sending}>
                  {clinic ? (sending ? 'Sending…' : 'Send repair request') : 'Submit repair form'}
                </button>
              </StickyActionBar>
              <div className="decision-actions">
                <button
                  className="decision-button decision-button--secondary"
                  type="button"
                  onClick={backToConfirmation}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </DecisionLayout>
  );
}
