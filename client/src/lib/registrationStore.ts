/**
 * Keeps the registrations that this browser tab sent, in `sessionStorage`.
 *
 * The confirmation and repair-form pages read the name and contact from here. The URL carries ids
 * only, so a link alone shows no name and no contact, and the client asks the server for no list of
 * registrations. A record lasts as long as the tab.
 */

/** Holds one registration that this tab sent. */
export interface SavedRegistration {
  /** Holds the registration number that the server gave. */
  id: number;
  /** Holds the provider id. */
  locationId: number;
  name: string;
  contact: string;
}

const keyFor = (id: number, locationId: number) => `boston-repair-registration:${locationId}:${id}`;

/**
 * Saves one registration under its registration number and provider id.
 *
 * @param record - The registration. It stays unchanged.
 * @remarks A failed write is dropped, so a registration that the server accepted still reaches the
 *   confirmation page.
 */
export function saveRegistration(record: SavedRegistration): void {
  try {
    window.sessionStorage.setItem(keyFor(record.id, record.locationId), JSON.stringify(record));
  } catch {
    // Storage is full or blocked. The confirmation page then reports that the tab holds no record.
  }
}

/**
 * Reads the registration that this tab saved.
 *
 * @param id - The registration number.
 * @param locationId - The provider id.
 * @returns The record, or `undefined` when the tab holds none, the entry is damaged, or storage is
 *   blocked.
 *
 * @example
 * saveRegistration({ id: 2, locationId: 1, name: 'Visitor', contact: '617-555-0100' });
 * readRegistration(2, 1)?.name; // 'Visitor'
 * readRegistration(1, 1); // undefined
 */
export function readRegistration(id: number, locationId: number): SavedRegistration | undefined {
  try {
    const raw = window.sessionStorage.getItem(keyFor(id, locationId));
    const record = raw === null ? null : (JSON.parse(raw) as Partial<SavedRegistration> | null);
    if (typeof record?.name !== 'string' || typeof record.contact !== 'string') return undefined;
    return { id, locationId, name: record.name, contact: record.contact };
  } catch {
    return undefined;
  }
}
