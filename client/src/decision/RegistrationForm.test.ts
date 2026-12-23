/**
 * @fileoverview RegistrationForm.test.ts
 *
 * Checks what the sign-up form accepts as a name and as a way to reach someone. If it is too
 * strict, people cannot sign up. If it is too loose, nobody can call them back.
 */

import { describe, expect, it } from 'vitest';
import { isPlausibleContact, validateRegistrationInput } from './RegistrationForm';

/** What counts as a phone number or an email address. */
describe('isPlausibleContact', () => {
  it('accepts a plain phone number', () => {
    expect(isPlausibleContact('617-555-0100')).toBe(true);
  });

  it('accepts a phone number with spaces and a leading +1', () => {
    expect(isPlausibleContact('+1 617 555 0100')).toBe(true);
  });

  it('accepts an email address', () => {
    expect(isPlausibleContact('denise@example.org')).toBe(true);
  });

  it('rejects a short string that is neither', () => {
    expect(isPlausibleContact('call me')).toBe(false);
  });

  it('rejects an email-shaped string with nothing after the dot', () => {
    expect(isPlausibleContact('denise@example.')).toBe(false);
  });

  it('rejects an empty string', () => {
    expect(isPlausibleContact('')).toBe(false);
  });
});

/** What the form says about each field. */
describe('validateRegistrationInput', () => {
  it('passes for a name and a phone number', () => {
    expect(validateRegistrationInput('Denise', '617-555-0100')).toEqual({});
  });

  it('passes for a name and an email address', () => {
    expect(validateRegistrationInput('Denise', 'denise@example.org')).toEqual({});
  });

  it('requires a name', () => {
    const errors = validateRegistrationInput('   ', '617-555-0100');
    expect(errors.name?.message).toMatch(/name/i);
    expect(errors.contact).toBeUndefined();
  });

  it('requires a contact', () => {
    const errors = validateRegistrationInput('Denise', '   ');
    expect(errors.contact?.message).toMatch(/phone number or an email/i);
    expect(errors.name).toBeUndefined();
  });

  it('rejects a contact that is neither a phone number nor an email address', () => {
    const errors = validateRegistrationInput('Denise', 'call me');
    expect(errors.contact?.message).toMatch(/phone number or an email/i);
  });

  it('reports both missing fields at once', () => {
    const errors = validateRegistrationInput('', '');
    expect(errors.name).toBeDefined();
    expect(errors.contact).toBeDefined();
  });
});
