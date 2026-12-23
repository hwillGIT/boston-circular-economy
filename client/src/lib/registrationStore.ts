/**
 * Keeps the registrations that this browser tab sent, in `sessionStorage` and in memory.
 *
 * The confirmation and repair-form pages read the name, contact, and context from here. The URL
 * carries no name and no contact, so a link alone shows neither, and the client asks the server for no list of
 * registrations. A stored record lasts as long as the tab. A record whose write failed lasts until
 * the page reloads.
 */

import type { LocationId } from './types';
import type { DecisionSearchParams } from '../decision/journeySearchParams';
import type { RepairItem } from '../decision/journeyState';
import type { SearchParams } from '../decision/searchParams';

/** Holds what filtered the provider page at the time of one registration. */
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

/** Holds one registration that this tab sent. */
export interface SavedRegistration {
  /** Holds the registration number that the server gave. */
  id: number;
  /** Holds the provider id. */
  locationId: LocationId;
  name: string;
  contact: string;
  context: RegistrationContext;
}

const keyFor = (id: number, locationId: LocationId) => `boston-repair-registration:${locationId}:${id}`;

// Holds the records that this page load saved, so a failed storage write loses none.
const saved = new Map<string, SavedRegistration>();

// A stored entry is untrusted text, so each field that a page reads is tested.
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
 * Saves one registration under its registration number and provider id.
 *
 * @param record - The registration. It stays unchanged.
 * @remarks A failed storage write keeps the record in memory and throws nothing, so the
 *   confirmation page shows a registration that the server accepted.
 */
export function saveRegistration(record: SavedRegistration): void {
  const key = keyFor(record.id, record.locationId);
  saved.set(key, { ...record });
  try {
    window.sessionStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Storage is full or blocked. The copy in `saved` answers the reads.
  }
}

/**
 * Reads the registration that this tab saved.
 *
 * @param id - The registration number.
 * @param locationId - The provider id.
 * @returns A new object: the copy in memory, else the stored entry. `undefined` when neither exists,
 *   or when the memory holds no copy and the entry is damaged or storage is blocked. A stored
 *   entry with a missing or damaged context gives the `listing` context.
 *
 * @example
 * saveRegistration({ id: 2, locationId: 1, name: 'Visitor', contact: '617-555-0100',
 *   context: { kind: 'listing' } });
 * readRegistration(2, 1)?.name; // 'Visitor'
 * readRegistration(1, 1); // undefined
 */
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
