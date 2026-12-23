/**
 * @fileoverview persona.ts
 *
 * A persona is what a visitor told us, put together: what they want to do, with what, and how
 * far they would go. It never says who they are.
 *
 * This file makes a persona out of the answers, and turns one back into a sentence people can
 * read.
 */

import { itemCategory, type JourneyState } from '../decision/journeyState';
import type { ValidSearchParams } from '../decision/searchParams';
import type { Persona } from '../lib/api';

/**
 * Builds a persona from the answers on the notepad.
 *
 * Visitors can type anything into the brand and model fields, even a name or a phone number.
 * Those fields are left out here, so nothing personal slips into our counts.
 */
export function personaFromJourney(journey: JourneyState): Persona {
  const categories = journey.items.map((item) => itemCategory(item.type));
  return {
    goal: journey.goal,
    item_condition: journey.condition,
    intent: journey.intent,
    item_categories: [
      ...new Set(categories.filter((category) => category !== null).sort()),
    ] as Persona['item_categories'],
    repair_mode: journey.repairMode,
    priority: journey.priority,
    travel_mode: journey.travelMode,
    willing_miles: journey.willingDistance,
  };
}

/**
 * Builds a persona for someone who used the search page. What they searched for counts more
 * than older answers on the notepad.
 */
export function personaFromSearch(search: ValidSearchParams, journey: JourneyState): Persona {
  return {
    ...personaFromJourney(journey),
    goal: search.serviceType === 'repair' ? 'repair' : 'reuse',
    item_categories: search.category ? [search.category] : [],
    willing_miles: Math.ceil(search.radius),
  };
}

/** Everyday words for every answer we know. */
const WORDS: Record<string, string> = {
  repair: 'repair it',
  reuse: 'give it to someone else',
  circular: 'other circular choices',
  recycle: 'recycle it',
  working: 'working item',
  broken: 'broken item',
  keep: 'wants to keep it',
  'pass-on': 'wants to pass it on',
  event: 'free repair event',
  shop: 'repair shop',
  money: 'saving money',
  time: 'saving time',
  walk: 'on foot',
  transit: 'public transit',
  bike: 'by bike',
  drive: 'by car',
};

/**
 * Puts a persona into words, such as "Repair it, clothing, saving money, public transit, within
 * 3 miles".
 */
export function describePersona(persona: Persona): string {
  const answers = [
    persona.goal,
    ...persona.item_categories,
    persona.item_condition,
    persona.intent,
    persona.repair_mode,
    persona.priority,
    persona.travel_mode,
  ].filter((answer): answer is NonNullable<typeof answer> => Boolean(answer));
  const words = answers.map((answer) => WORDS[answer] ?? answer);
  const miles = persona.willing_miles;
  if (miles) words.push(`within ${miles} ${miles === 1 ? 'mile' : 'miles'}`);
  const sentence = words.join(', ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
