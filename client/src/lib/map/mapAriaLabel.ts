/**
 * Writes the announcement of the map region from the provider count.
 *
 * The map is a supplementary view of the provider list. The announcement
 * states the count and points to the list for full details. The count
 * sits inside the sentence, so one function owns the whole text and a
 * later translation replaces one string.
 *
 * @param count - The number of providers on the map.
 * @returns `Map view of 1 provider. Use the list for full details and
 *   contact information.` for 1. The same sentence with `<count> providers`
 *   for any other number, including 0.
 *
 * @example
 * mapAriaLabel(1);
 * // 'Map view of 1 provider. Use the list for full details and contact information.'
 * mapAriaLabel(2);
 * // 'Map view of 2 providers. Use the list for full details and contact information.'
 */
export function mapAriaLabel(count: number): string {
  return count === 1
    ? 'Map view of 1 provider. Use the list for full details and contact information.'
    : `Map view of ${count} providers. Use the list for full details and contact information.`;
}
