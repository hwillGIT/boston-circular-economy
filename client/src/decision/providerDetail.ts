/**
 * @fileoverview providerDetail.ts
 *
 * Decides what a place's own page should talk about.
 *
 * A shop may repair shoes and sell clothes. Someone who searched for shoe repair should read
 * about that first. Someone who came straight from a link should read about the shop in
 * general.
 */

import type { RegistrationContext } from '../lib/registrationStore';
import type { Location } from '../lib/types';
import { searchParamsFromJourney } from './journeySearchParams';
import { firstIncompleteRoute, type JourneyState } from './journeyState';
import { adaptRepairOptions, adaptSearchOptions, type RepairOption } from './optionAdapter';
import {
  checkSearchParams,
  searchContext,
  type SearchParams,
  type ValidSearchParams,
} from './searchParams';

/**
 * How the visitor got here: from a search, through the guided questions, or straight to the
 * listing.
 */
export type ProviderContext =
  | { kind: 'search'; params: ValidSearchParams }
  | { kind: 'journey' }
  | { kind: 'listing' };

/** Works that out. A search in the address comes first, then finished answers on the notepad. */
export function providerContext(search: SearchParams, journey: JourneyState): ProviderContext {
  const check = checkSearchParams(search);
  if (check.valid) return { kind: 'search', params: check.params };
  return firstIncompleteRoute(journey) === null ? { kind: 'journey' } : { kind: 'listing' };
}

/**
 * Writes it down with a sign-up, so the pages afterwards can lead back to the same list and
 * remember the same item.
 */
export function registrationContext(
  search: SearchParams,
  journey: JourneyState,
): RegistrationContext {
  const { kind } = providerContext(search, journey);
  if (kind === 'search') return { kind, link: searchContext(search) };
  if (kind === 'listing') return { kind };
  const [{ type, brand, model }] = journey.items;
  return { kind, results: searchParamsFromJourney(journey), item: { type, brand, model } };
}

/**
 * Prepares a place for its page.
 *
 * It may come back with nothing, when the place does not do what the visitor asked for. The
 * page then says so instead of showing the wrong service.
 */
export function adaptProvider(
  location: Location,
  context: ProviderContext,
  journey: JourneyState,
): RepairOption | undefined {
  if (context.kind === 'search') {
    const { serviceType, category } = context.params;
    return adaptSearchOptions([location], serviceType, category)[0];
  }
  if (context.kind === 'journey') return adaptRepairOptions([location], journey)[0];
  return (['repair', 'reuse', 'recycle'] as const)
    .flatMap((goal) => adaptRepairOptions([location], { goal, items: [], locationInput: '' }))
    .at(0);
}
