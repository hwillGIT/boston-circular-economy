/**
 * @fileoverview registrationStore.ts
 *
 * Remembers the sign-ups sent from this browser tab, so the confirmation page can show them.
 *
 * A name and a phone number should never appear in a web address, where they could be shared by
 * accident. They stay in the tab instead, and disappear when it closes.
 */

import type { LocationId } from './types';
import type { DecisionSearchParams } from '../decision/journeySearchParams';
import type { RepairItem } from '../decision/journeyState';
import type { SearchParams } from '../decision/searchParams';

/**
 * How the visitor found the place, so "back" can return them to the same list: from a search,
 * from the guided questions, or straight from a listing.
 */
export type RegistrationContext =
  | { kind: 'search'; link: SearchParams }
  | {
      kind: 'journey';
      /** Holds the `/results` parameters of the journey. */
      results: DecisionSearchParams;
      /** Holds the first item of the journey. */
      item?: Pick<RepairItem, 'type' | 'brand' | 'model'>;
    }
  | { kind: 'listing' };

/** One sign-up that this tab sent, with the visitor's name and contact details. */
export interface SavedRegistration {
  /** The number the server gave it. */
  id: number;
  /** The place it was sent to. */
  locationId: LocationId;
  name: string;
  contact: string;
  context: RegistrationContext;
}

/** The label a sign-up is filed under in the browser. */
const keyFor = (id: number, locationId: LocationId) => `boston-repair-registration:${locationId}:${id}`;

/**
 * A second copy, kept in memory. If the browser refuses to store anything, this one still works
 * until the page reloads.
 */
const saved = new Map<string, SavedRegistration>();

/**
 * Reads back how the visitor found the place, and checks it first.
 *
 * Anything stored in a browser can be edited or damaged. When it does not look right, we treat
 * the visitor as someone who came straight from a listing, which always works.
 */
function storedContext(value: unknown): RegistrationContext {
  const context = value as RegistrationContext | null | undefined;
  if (context?.kind === 'search' && context.link) return context;
  if (context?.kind === 'journey' && context.results) {
    const { item } = context;
    const texts = item ? [item.type, item.brand, item.model] : [];
    if (texts.every((text) => typeof text === 'string')) return context;
  }
  return { kind: 'listing' };
}

/**
 * Files one sign-up. A full or blocked store is no reason to alarm someone whose sign-up went
 * through, so that failure stays quiet.
 */
export function saveRegistration(record: SavedRegistration): void {
  const key = keyFor(record.id, record.locationId);
  saved.set(key, { ...record });
  try {
    window.sessionStorage.setItem(key, JSON.stringify(record));
  } catch {
    // The browser refused. The copy in `saved` takes over until the page reloads.
  }
}

/** Finds a sign-up again, or gives nothing when this tab never sent it. */
export function readRegistration(id: number, locationId: LocationId): SavedRegistration | undefined {
  const key = keyFor(id, locationId);
  const held = saved.get(key);
  if (held) return { ...held };
  try {
    const raw = window.sessionStorage.getItem(key);
    const record = raw === null ? null : (JSON.parse(raw) as Partial<SavedRegistration> | null);
    if (typeof record?.name !== 'string' || typeof record.contact !== 'string') return undefined;
    const { name, contact } = record;
    return { id, locationId, name, contact, context: storedContext(record.context) };
  } catch {
    return undefined;
  }
}
