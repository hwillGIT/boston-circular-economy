/**
 * Renders the registration request form for one provider, and the two checks that gate it.
 *
 * The form turns a visitor name and contact into one registration on the server. It then opens the
 * confirmation page for that registration. The provider confirms a registration by phone, so the
 * contact check stays loose. A wrong rejection costs more than a loose acceptance.
 */

import type { LocationId } from '../lib/types';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { createRegistration, isServiceMissing } from '../lib/api';
import { saveRegistration } from '../lib/registrationStore';
import { useJourneyState } from './journeyState';
import { registrationContext } from './providerDetail';
import { searchContext } from './searchParams';
import './decision.css';

/**
 * Decides whether a contact looks like a phone number or an email address.
 *
 * @param value - The contact text. Leading and trailing spaces are ignored.
 * @returns `true` when one of two tests passes, in this order. First, the text holds 7 or more digits
 *   anywhere. Second, the first `@` is not the first character, and the text after it holds a dot.
 *   That dot is neither the first nor the last character after the `@`. Otherwise `false`, including
 *   for `''`.
 * @remarks The email test reads the first `@` and the first dot after it, so `a@b.c@d` passes.
 *
 * @example
 * isPlausibleContact('+1 617 555 0100'); // true
 * isPlausibleContact('visitor@example.org'); // true
 * isPlausibleContact('abc1234567'); // true
 * isPlausibleContact('a@b..'); // true
 * isPlausibleContact('call me'); // false
 * isPlausibleContact('visitor@example.'); // false
 * isPlausibleContact('@x.y'); // false
 * isPlausibleContact('123456'); // false
 */
export function isPlausibleContact(value: string): boolean {
  // Step 1: trim the text, which both tests read.
  const trimmed = value.trim();
  // Step 2: the digit test. Seven digits make a phone number, whatever else the text holds.
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 7) return true;
  // Step 3: the email test. A first `@` after position 0 starts the domain. The domain needs a dot
  // with a character on each side.
  const at = trimmed.indexOf('@');
  if (at > 0) {
    const domain = trimmed.slice(at + 1);
    if (domain.includes('.') && domain.indexOf('.') > 0 && domain.indexOf('.') < domain.length - 1)
      return true;
  }
  // Step 4: both tests failed.
  return false;
}

/**
 * Holds the field messages of the registration form. A key exists only for a field that failed.
 */
export interface RegistrationErrors {
  /** Explains a failed name field. */
  name?: string;
  /** Explains a failed contact field. */
  contact?: string;
}

/**
 * Checks the two form fields and gives one plain-words message for each field that fails.
 *
 * @param name - The visitor name. It passes when it holds a character other than whitespace.
 * @param contact - The phone number or email address. It passes when it holds a character other than
 *   whitespace and `isPlausibleContact` accepts it.
 * @returns A new object. `name` holds a message for a blank name. `contact` holds one message for a
 *   blank contact and the same message for a contact that `isPlausibleContact` rejects. A field that
 *   passes has no key, so `{}` means both fields pass, and both keys can appear together.
 * @remarks The form sends the request only when the result is `{}`.
 *
 * @example
 * validateRegistrationInput('Visitor', '617-555-0100'); // {}
 * validateRegistrationInput('  ', '617-555-0100'); // { name: 'Enter your name.' }
 * validateRegistrationInput('Visitor', 'call me');
 * // { contact: 'Enter a phone number or an email address.' }
 * validateRegistrationInput('', '');
 * // { name: 'Enter your name.', contact: 'Enter a phone number or an email address.' }
 */
export function validateRegistrationInput(name: string, contact: string): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (name.trim().length === 0) {
    errors.name = 'Enter your name.';
  }
  if (contact.trim().length === 0) {
    errors.contact = 'Enter a phone number or an email address.';
  } else if (!isPlausibleContact(contact)) {
    errors.contact = 'Enter a phone number or an email address.';
  }
  return errors;
}

/**
 * Configures `RegistrationForm`, and states what the form renders in each state.
 *
 * Rendered states:
 * - Idle: a heading, an intro sentence that names the provider, a name field, a contact field, and an
 *   enabled submit button.
 * - Failed check or failed request: an alert summary lists the messages. Each field message also
 *   shows under its field, with `aria-invalid` set on that field.
 * - Sending: the submit button is disabled and reads `Recording…`.
 * - Recorded: the browser moves to the confirmation page, which shows the registration.
 */
export interface RegistrationFormProps {
  /** Identifies the provider. It is sent as `location_id` and put in the confirmation URL as
   * `location`. */
  locationId: LocationId;
  /** Names the provider in the intro sentence. */
  providerName: string;
}

/**
 * Collects a name and a contact, records one registration request, and opens its confirmation page.
 *
 * @remarks
 * The submit handler runs these steps in order:
 *
 * 1. Stop the browser form submit.
 * 2. Run `validateRegistrationInput`, store the result as the field messages, and clear the request
 *    message from an earlier attempt.
 * 3. Return when any field message exists. Step 4 and later run only for a valid pair.
 * 4. Set the sending flag, which disables the submit button.
 * 5. Call `createRegistration`, defined in `lib/api/registrations.ts` and re-exported by `lib/api`.
 *    It sends one `POST` to `${API_BASE}/registrations` with `location_id`, the trimmed `name`, and
 *    the trimmed `contact`.
 * 6. On success, save the name, contact, and `registrationContext` for this tab with
 *    `saveRegistration`. Then navigate to `/confirmation` with the new registration `id` as
 *    `registration`, `locationId` as `location`, and the params of a `/search` link. The
 *    confirmation page reads the saved record.
 * 7. On any throw in steps 5 and 6, show one sentence: that the server takes no registrations when
 *    `isServiceMissing` accepts the error, else that the request was not recorded. The typed values
 *    stay in the fields.
 * 8. Clear the sending flag. The step runs after success too.
 *
 * Failure residue: a request that failed after the server accepted it leaves one recorded
 * registration, and the next submit sends a second `POST`. A response without `data` makes
 * `createRegistration` resolve to `undefined`, and reading `registration.id` throws `TypeError`, so
 * step 7 runs after the server accepted the request.
 *
 * Overlap: the disabled submit button is the guard on a second submit. Two overlapping calls each
 * send one `POST`.
 */
export function RegistrationForm({ locationId, providerName }: RegistrationFormProps) {
  const navigate = useNavigate();
  // Holds the params of a `/search` link from the provider page URL, for step 6.
  const link = searchContext(useSearch({ strict: false }));
  const journey = useJourneyState();
  // The two typed values start empty. The field messages and the request message are separate state,
  // because a new submit replaces both.
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  async function handleSubmit(event: FormEvent) {
    // Step 1: stop the browser form submit.
    event.preventDefault();
    // Step 2: the result feeds the render and the check in step 3.
    const fieldErrors = validateRegistrationInput(name, contact);
    setErrors(fieldErrors);
    setSubmitError('');
    // Step 3: return when any field message exists.
    if (Object.keys(fieldErrors).length > 0) return;
    // Step 4: set the sending flag.
    setSubmitting(true);
    try {
      // Step 5: the request carries the trimmed values.
      const registration = await createRegistration({
        location_id: locationId,
        name: name.trim(),
        contact: contact.trim(),
      });
      // Step 6: the tab keeps the record for the follow-up pages, and the URL carries the response
      // id, the provider id, and the `/search` params.
      saveRegistration({
        id: registration.id,
        locationId,
        name: name.trim(),
        contact: contact.trim(),
        context: registrationContext(link, journey),
      });
      void navigate({
        to: '/confirmation',
        search: { registration: registration.id, location: locationId, ...link },
      });
    } catch (err) {
      // Step 7: a server without the route gets its own sentence, so the visitor does not retry.
      setSubmitError(
        isServiceMissing(err)
          ? 'This server does not accept registrations yet. Contact the provider directly.'
          : 'Your request could not be recorded. Check your connection and try again.',
      );
    } finally {
      // Step 8: clear the sending flag.
      setSubmitting(false);
    }
  }

  // The summary lists the name message, the contact message, and the request message, in that order.
  const errorList = [
    ...(errors.name ? [errors.name] : []),
    ...(errors.contact ? [errors.contact] : []),
    ...(submitError ? [submitError] : []),
  ];

  return (
    <section className="registration-form" aria-labelledby="registration-heading">
      <h2 id="registration-heading">Register with this provider</h2>
      <p>
        Leave your name and a phone number or email address and we will record a registration
        request with {providerName}. The provider will confirm by phone &mdash; this is not a
        booking yet.
      </p>
      {errorList.length > 0 && (
        <div className="decision-error-summary" role="alert">
          <p>There is a problem with your registration:</p>
          <ul>
            {errorList.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="registration-fields">
          <label htmlFor="registration-name">
            Your name
            <input
              id="registration-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'registration-name-error' : undefined}
            />
          </label>
          {errors.name && (
            <p className="registration-field-error" id="registration-name-error">
              {errors.name}
            </p>
          )}
          <label htmlFor="registration-contact">
            Phone number or email address
            <input
              id="registration-contact"
              name="contact"
              type="text"
              autoComplete="tel"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              aria-invalid={Boolean(errors.contact)}
              aria-describedby={errors.contact ? 'registration-contact-error' : undefined}
            />
          </label>
          {errors.contact && (
            <p className="registration-field-error" id="registration-contact-error">
              {errors.contact}
            </p>
          )}
        </div>
        <div className="decision-actions">
          <button className="decision-button" type="submit" disabled={submitting}>
            {submitting ? 'Recording…' : 'Register with this provider'}
          </button>
        </div>
      </form>
    </section>
  );
}
