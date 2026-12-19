import type { JourneyState } from './journeyState';

/**
 * Repeats the search back as one line of period-separated parts, so a result list explains itself.
 *
 * @param journey - The journey to summarize. The journey stays unchanged.
 * @returns A string that ends in a period. The parts appear in this order, separated by `. `:
 *   1. The item types joined by `, `. The part is left out when the joined text is `''`.
 *   2. The goal word: `Reuse`, `Recycle`, `Circular`, or `Repair`. A missing goal and `repair` both
 *      give `Repair`.
 *   3. `Free first` for the priority `money`, or `Soonest first` for `time`.
 *   4. `Near` and the trimmed `locationInput`, when the trimmed text is not empty.
 *   5. `Up to N miles` for any `willingDistance` other than `undefined`, with `mile` for 1.
 * @remarks Every part comes from the journey. The item, priority, place, and distance parts are left
 *   out when they have no answer, and the goal part always appears. An item with an empty `type`
 *   adds an empty entry to the joined list. The types `''` and `Shoes` give the first
 *   part `, Shoes`. A `willingDistance` of 0 gives `Up to 0 miles`.
 *
 * @example
 * resultSummaryLine({
 *   goal: 'repair',
 *   items: [{ id: 'a', type: 'Clothing or textiles', brand: '', model: '' }, { id: 'b', type: 'Tool', brand: '', model: '' }],
 *   priority: 'money',
 *   locationInput: '02131',
 *   willingDistance: 5,
 * });
 * // 'Clothing or textiles, Tool. Repair. Free first. Near 02131. Up to 5 miles.'
 * resultSummaryLine({ items: [], locationInput: '' }); // 'Repair.'
 * resultSummaryLine({ goal: 'circular', priority: 'time', willingDistance: 1, items: [], locationInput: '' });
 * // 'Circular. Soonest first. Up to 1 mile.'
 */
export function resultSummaryLine(journey: JourneyState): string {
  // Step 1: the item part opens the list that steps 2 to 5 extend.
  const parts: string[] = [];
  const items = journey.items.map((item) => item.type).join(', ');
  if (items) parts.push(items);
  // Step 2: add the goal word. Any goal other than the three named ones reads as repair.
  const goalWord =
    journey.goal === 'reuse'
      ? 'Reuse'
      : journey.goal === 'recycle'
        ? 'Recycle'
        : journey.goal === 'circular'
          ? 'Circular'
          : 'Repair';
  parts.push(goalWord);
  // Step 3: the priority part.
  if (journey.priority === 'money') parts.push('Free first');
  if (journey.priority === 'time') parts.push('Soonest first');
  // Step 4: the place part, from the trimmed input.
  const place = journey.locationInput.trim();
  if (place) parts.push(`Near ${place}`);
  // Step 5: the distance part, with the singular `mile` for 1.
  if (journey.willingDistance !== undefined) {
    parts.push(
      `Up to ${journey.willingDistance} ${journey.willingDistance === 1 ? 'mile' : 'miles'}`,
    );
  }
  // Step 6: join the parts and close the line with a period.
  return parts.join('. ') + '.';
}
