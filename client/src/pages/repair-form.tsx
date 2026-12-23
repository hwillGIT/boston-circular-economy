/**
 * Collects a repair request in three steps, at `/repair-form`.
 *
 * The page collects a repair request in three form steps and ends on a preview note that the
 * visitor copies, edits, or prints.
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
import { readRegistration } from '../lib/registrationStore';

/**
 * Registers the route for `/repair-form`.
 *
 * `validateSearch` runs {@link parseRepairFormSearchParams}. The page component is
 * {@link RepairFormPage}.
 */
export const Route = createFileRoute('/repair-form')({
  validateSearch: (search) => parseRepairFormSearchParams(search),
  component: RepairFormPage,
});

/**
 * Carries the provider and registration ids into the form.
 *
 * `location` is the provider id, and the note names that provider. `registration` is the optional
 * registration id that fills the name and contact fields. The router coerces a numeric-looking
 * value to a number, so each id is a `string` or a `number`. The `SearchParams` keys lead back to a
 * `/search` list.
 */
export interface RepairFormSearchParams extends SearchParams {
  registration?: string | number;
  location?: string | number;
}

/**
 * Keeps each id that has an id shape and drops every other value.
 *
 * @param raw - The search object from the router.
 * @returns A new object with `registration` and `location`. A key holds its value when the value
 *   is a `string` or an integer `number`. Any other value gives `undefined`. The four `/search`
 *   params join it when `checkSearchParams` accepts them.
 *
 * @example
 * parseRepairFormSearchParams({ location: '24' });
 * // { registration: undefined, location: '24' }
 */
export function parseRepairFormSearchParams(
  raw: Record<string, unknown>,
): RepairFormSearchParams {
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

/** Matches a Massachusetts ZIP code, the only kind the server accepts. */
const ZIP_CODE = /^0(1\d|2[0-7])\d{2}$/;

/** Holds the result of {@link checkRepairFormParams}: the numeric ids, or the list of problems. */
export type RepairFormCheck =
  | { valid: true; params: { registrationId?: number; locationId: LocationId } }
  | { valid: false; problems: string[] };

/**
 * Converts the ids to positive whole numbers, or lists what is wrong.
 *
 * @param search - The parsed search params.
 * @returns `{ valid: true, params: { registrationId, locationId } }` when the checks pass.
 *   `registrationId` is `undefined` when the `registration` param is absent. Otherwise
 *   `{ valid: false, problems }`, with one sentence for each bad id.
 * @remarks
 * 1. The provider id is required. A `number` stays as it is, and any other value goes through
 *    `Number(value)`. An id is valid when it is defined and converts to an integer above 0.
 * 2. The registration id is checked only when `search.registration` is not `undefined`, with the
 *    same rule.
 * 3. A bad provider id or a bad present registration id makes the result invalid.
 *
 * @example
 * checkRepairFormParams({ location: 24 });
 * // { valid: true, params: { registrationId: undefined, locationId: 24 } }
 * checkRepairFormParams({ registration: 'x', location: 24 });
 * // { valid: false, problems: ['Registration is missing or not a valid number.'] }
 * checkRepairFormParams({ registration: 3 });
 * // { valid: false, problems: ['Provider is missing or not valid.'] }
 */
export function checkRepairFormParams(search: RepairFormSearchParams): RepairFormCheck {
  const problems: string[] = [];
  const toId = (value: string | number | undefined, label: string): number | null => {
    const id = typeof value === 'number' ? value : Number(value);
    if (value === undefined || !Number.isInteger(id) || id <= 0) {
      problems.push(`${label} is missing or not a valid number.`);
      return null;
    }
    return id;
  };
  // The router reads an id made only of digits as a number.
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

/**
 * Holds the answers that {@link buildRepairNote} formats.
 *
 * `tried`, `triedDetail`, `brand`, `model`, `year`, and `phone` are optional. `tried` is `'yes'` or
 * `'no'`. The required fields are `provider`, `item`, `problem`, `firstName`, `lastName`, and
 * `email`.
 */
export interface RepairNoteDetails {
  provider: string;
  item: string;
  problem: string;
  tried?: 'yes' | 'no';
  triedDetail?: string;
  brand?: string;
  model?: string;
  year?: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

/**
 * Formats the form answers as a plain-text note that the visitor takes to the provider.
 *
 * @param details - The answers. The object stays unchanged.
 * @returns The note as lines joined by `\n`. Lines appear in this order.
 *   1. The title `Repair note — <provider>`, then `Item:` and `What is wrong:`.
 *   2. `Tried to fix it before:` when `tried` is `'yes'` (with ` — <detail>` when the trimmed
 *      detail has text) or `'no'`.
 *   3. `Brand:` and `Model:` when the trimmed text has a character, then `Year bought:` when `year`
 *      is truthy.
 *   4. `Name:` from the trimmed first and last names joined by a space, when the result has text.
 *   5. `Email:` and `Phone:` when the trimmed text has a character.
 *   6. A blank line and `Bring this note with you to <provider>.`
 *
 * @example
 * buildRepairNote({ provider: 'Fixit Clinic', item: 'Jacket', problem: 'Zipper stuck',
 *   tried: 'yes', triedDetail: ' Pliers ', brand: ' Levi ', model: '', year: '2019',
 *   firstName: 'First', lastName: 'Last', email: 'd@x.org', phone: ' 617-555-0100 ' });
 * // Repair note — Fixit Clinic
 * // Item: Jacket
 * // What is wrong: Zipper stuck
 * // Tried to fix it before: Yes — Pliers
 * // Brand: Levi
 * // Year bought: 2019
 * // Name: First Last
 * // Email: d@x.org
 * // Phone: 617-555-0100
 * //
 * // Bring this note with you to Fixit Clinic.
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
 * Derives the first-name and last-name form values from a registration name.
 *
 * @returns `firstName` is the first word. `lastName` is the remaining words joined by one space.
 *   Both are `''` for a blank name.
 *
 * @example
 * splitRegistrationName('First Last'); // { firstName: 'First', lastName: 'Last' }
 * splitRegistrationName('  First  Middle   Last '); // { firstName: 'First', lastName: 'Middle Last' }
 * splitRegistrationName('   '); // { firstName: '', lastName: '' }
 */
export function splitRegistrationName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
}

/**
 * Sorts a registration contact into an email or a phone number.
 *
 * @param contact - Holds an email address or a phone number, as the registration stores it.
 * @returns The trimmed text goes to `email` when it holds an `@`, and to `phone` otherwise. The
 *   other field is `''`.
 *
 * @example
 * splitRegistrationContact(' d@x.org '); // { email: 'd@x.org', phone: '' }
 * splitRegistrationContact('617-555-0100'); // { email: '', phone: '617-555-0100' }
 */
export function splitRegistrationContact(contact: string): { email: string; phone: string } {
  const trimmed = contact.trim();
  return trimmed.includes('@') ? { email: trimmed, phone: '' } : { email: '', phone: trimmed };
}

/** Names the visible step: the three form steps, then the finished `note`. */
type FormStep = 1 | 2 | 3 | 'note';

/** Tracks the load progress of the provider. `ready` carries the provider name and phone. */
type LoadState =
  | { status: 'loading' }
  | { status: 'load-error' }
  | { status: 'ready'; providerName: string; providerPhone?: string };

/** Names steps 1 to 3, indexed from 0. */
const STEP_LABELS = ['Your item', 'About you', 'Agreement'] as const;

/** Lists the years for the purchase-year select: this year down to 1950, then an unknown-year choice. */
function yearOptions(): string[] {
  const current = new Date().getFullYear();
  const years: string[] = [];
  for (let year = current; year >= 1950; year -= 1) years.push(String(year));
  years.push("I don't know");
  return years;
}

/**
 * Renders the three form steps and the final note.
 *
 * @remarks
 * 1. The page reads the search params and runs {@link checkRepairFormParams}. With a registration
 *    id, the record from `readRegistration` gives the starting `item`, `brand`, and `model`: the
 *    item of a `journey` context. Without a registration id, the first item of the stored journey
 *    gives them when `providerContext` gives `journey`. Otherwise the three fields start empty.
 * 2. For valid ids, an effect calls `getLocation(locationId)`.
 * 3. With a registration id, the effect then reads the record with `readRegistration`.
 * 4. {@link splitRegistrationName} and {@link splitRegistrationContact} fill the first name,
 *    last name, email, and phone from that record.
 * 5. The state becomes `ready`. A rejection of `getLocation` sets `load-error`, and Try again
 *    repeats steps 2 to 5 in the same page.
 * 6. Step 1 needs a non-blank item and problem. Step 2 needs a first name, a last name, and an
 *    email. Each `Next` button stays disabled until its step is ready.
 * 7. Step 3 needs the waiver box ticked. Submit with the box clear sets the error and moves focus
 *    to the box. Submit with the box ticked sends the request when the place is a clinic that
 *    receives them, and opens its tracking page. For any other place it moves to the `note` step.
 * 8. The `note` step shows the text from {@link buildRepairNote}, with Copy, Edit, and Print.
 *
 * The page keeps every answer in component state. The answers leave the page in a clinic request, or
 * in the note through the clipboard or the print dialog.
 */
function RepairFormPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const check = checkRepairFormParams(search);
  const journey = useJourneyState();
  // The record holds the item of its own journey. A later journey describes another item, so a URL
  // that names a registration reads the record alone.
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
  // Try again raises the count, which runs the load effect again.
  const [attempt, setAttempt] = useState(0);

  // Step 1, Your item. `firstItem` supplies `item`, `brand`, and `model`.
  const [item, setItem] = useState(firstItem?.type ?? '');
  const [problem, setProblem] = useState('');
  const [tried, setTried] = useState<'' | 'yes' | 'no'>('');
  const [triedDetail, setTriedDetail] = useState('');
  const [brand, setBrand] = useState(firstItem?.brand ?? '');
  const [model, setModel] = useState(firstItem?.model ?? '');
  const [year, setYear] = useState('');

  // Step 2, About you. The registration fills these fields once it loads.
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // A clinic request credits the repair to this ZIP code.
  const [zipcode, setZipcode] = useState(() => {
    const known = String(search.zipcode ?? journey.locationInput).trim();
    return ZIP_CODE.test(known) ? known : '';
  });

  // Step 3, Agreement.
  const [waiver, setWaiver] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [waiverError, setWaiverError] = useState(false);

  // `clinic` is set when the place receives requests here. The form then sends the request and opens
  // its tracking page. For every other place it ends with the note.
  const [clinic, setClinic] = useState<Clinic>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const submission = useRef<{ id?: string; content: string }>(undefined);

  // The note step. `copied` is `true` for 3 seconds after a successful copy.
  const [copied, setCopied] = useState(false);

  // Load sequence: the provider first, then the registration when the URL names one. The
  // cancelled flag drops the result of a request that finished after the ids changed. A new attempt
  // count runs the sequence again.
  useEffect(() => {
    if (!check.valid) return;
    const { registrationId, locationId } = check.params;
    let cancelled = false;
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
        // Without a record, the name and contact fields stay blank, and the form continues to
        // `ready`.
        setState({ status: 'ready', providerName: location.name, providerPhone: location.phone });
      } catch {
        if (!cancelled) setState({ status: 'load-error' });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(search), attempt]);

  // Returns to `/confirmation` with the same ids and `/search` params, or to the first decision step
  // when the ids are invalid. Step 1, the loading and load-error views, `Cancel`, and the `note` step use it.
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

  // Step readiness. Each `Reason` is the text of the disabled-button strip in its step.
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

  // The note input: trimmed item and problem, empty choices as `undefined`, and `your provider`
  // before the provider loads.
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

  // Copy sequence: the clipboard API first. When it rejects, a temporary textarea with
  // `document.execCommand('copy')` is the second attempt. `copied` shows the outcome for 3 seconds.
  async function copyNote() {
    try {
      await navigator.clipboard.writeText(noteText);
      setCopied(true);
    } catch {
      // The clipboard API rejected, so the textarea route copies the same text.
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
      // The same request keeps its number when it is sent again, so the clinic gets it once.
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
          'Your request was not sent. Check your email address and your connection, then try again.',
      );
      setSending(false);
    }
  }

  // View 1: invalid ids list each problem and offer links out of the page.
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

  // Views 2 and 3: the loading notice, then the load-error notice with a retry action.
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
          <p>We could not load the provider right now. Your answers are not lost.</p>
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

  // Step navigation: Back moves one step down, and `note` returns to step 3.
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

  // Steps 1 to 3 render a sticky action bar, so their layout class `decision-main--has-bar`
  // reserves room for it. The `note` step uses `decision-main--wide` alone.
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
              {/* `Next` sits in the sticky action bar, inside the form, so it submits the form. The
                  disabled reason shows in the bar strip above the button. */}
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
              {/* `Next` sits in the sticky action bar, inside the form, so it submits the form. The
                  disabled reason shows in the bar strip above the button. */}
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
                  // Require the waiver box. Show the error, then scroll to the box and focus it,
                  // so the sticky bar leaves the error visible.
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
              {/* `Submit repair form` sits in the sticky action bar, inside the form. The button
                  stays enabled, so a tap with the waiver clear shows the waiver error. */}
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
