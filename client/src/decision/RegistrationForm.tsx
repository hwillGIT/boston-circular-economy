/**
 * @fileoverview RegistrationForm.tsx
 *
 * The form for signing up with a place: a name, and a way to reach the visitor.
 *
 * A sign-up is a request, and the place still has to say yes. The form says so, because nobody
 * should turn up thinking they have an appointment.
 */

import type { LocationId } from '../lib/types';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { createRegistration, isServiceMissing } from '../lib/api';
import { withReference } from '../lib/errors/errorCatalog';
import { saveRegistration } from '../lib/registrationStore';
import { useJourneyState } from './journeyState';
import { registrationContext } from './providerDetail';
import { searchContext } from './searchParams';
import './decision.css';

/**
 * Says whether something could be a phone number or an email address.
 *
 * It is generous on purpose. People write phone numbers in many ways, and turning away a good
 * one is worse than letting an odd one through.
 */
export function isPlausibleContact(value: string): boolean {
  // Spaces before and after do not count.
  const trimmed = value.trim();
  // Seven digits or more look like a phone number, whatever stands between them.
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 7) return true;
  // An email address has something before the `@`, and a dot somewhere in the middle of what
  // follows.
  const at = trimmed.indexOf('@');
  if (at > 0) {
    const domain = trimmed.slice(at + 1);
    if (domain.includes('.') && domain.indexOf('.') > 0 && domain.indexOf('.') < domain.length - 1)
      return true;
  }
  // It looks like neither of the two.
  return false;
}

/** What is wrong with the form, one sentence for each field. */
export interface RegistrationErrors {
  /** What is wrong with the name. */
  name?: string;
  /** What is wrong with the phone number or email address. */
  contact?: string;
}

/** Checks both fields and says what to fix. */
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

/** What the form needs to know. */
export interface RegistrationFormProps {
  /** The place to sign up with. */
  locationId: LocationId;
  /** Its name, to show in the introduction. */
  providerName: string;
}

/** Draws the form and sends it. */
export function RegistrationForm({ locationId, providerName }: RegistrationFormProps) {
  const navigate = useNavigate();
  // The search that led here, so the next pages can lead back to it.
  const link = searchContext(useSearch({ strict: false }));
  const journey = useJourneyState();
  // Problems with a field and problems with sending are kept apart. Each has its own spot on
  // the page.
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  /**
   * Runs when the visitor presses the button.
   *
   * 1. Check both fields, and stop when something is missing.
   * 2. Send the sign-up.
   * 3. Remember it in this tab, and go to the confirmation page.
   *
   * When sending fails, the form keeps everything that was typed.
   */
  async function handleSubmit(event: FormEvent) {
    // Keep the browser from sending the form itself, which would reload the page.
    event.preventDefault();
    // Check both fields, and show what is wrong next to them.
    const fieldErrors = validateRegistrationInput(name, contact);
    setErrors(fieldErrors);
    setSubmitError('');
    // Something is missing, so stop here.
    if (Object.keys(fieldErrors).length > 0) return;
    // Gray out the button, so nobody sends the form twice.
    setSubmitting(true);
    try {
      // Send it without the stray spaces.
      const registration = await createRegistration({
        location_id: locationId,
        name: name.trim(),
        contact: contact.trim(),
      });
      // Remember it in this tab. The address of the next page only gets numbers, and no name or
      // phone number.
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
      // If the server cannot take sign-ups yet, say so. Trying again would not help.
      setSubmitError(
        isServiceMissing(err)
          ? 'This server does not accept registrations yet. Contact the provider directly.'
          : withReference(
              'Your request could not be recorded. Check your connection and try again.',
              err,
            ),
      );
    } finally {
      // The button works again, whatever happened.
      setSubmitting(false);
    }
  }

  // The box at the top lists every problem, in the order of the fields.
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
