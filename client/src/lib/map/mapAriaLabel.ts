/**
 * @fileoverview mapAriaLabel.ts
 *
 * Describes the map to people who cannot see it.
 */

/**
 * Says how many places the map shows, and points to the list, which has the same places in
 * full. Nobody should have to use a map to get an address.
 */
export function mapAriaLabel(count: number): string {
  return count === 1
    ? 'Map view of 1 provider. Use the list for full details and contact information.'
    : `Map view of ${count} providers. Use the list for full details and contact information.`;
}
