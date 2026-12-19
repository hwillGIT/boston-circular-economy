/**
 * The public surface of the `fetch` layer in `lib/api/`.
 *
 * @remarks
 * Each `export *` re-exports one sibling module, in this order:
 *
 * 1. `client`: `API_BASE`, `REQUEST_ID_HEADER`, `PaginatedResponse`, `ApiError`, `requestIdOf`,
 *    `fetchJSON` and `healthCheck`. The four modules below import `API_BASE` and `fetchJSON` from it.
 * 2. `locations`: `LocationFilters`, `getLocations`, `getAllLocations`, `getLocation`,
 *    `getNearbyLocations` and `geocodeZip`.
 * 3. `feedback`: `FeedbackKind`, `CreateFeedbackInput`, `FeedbackRecord` and `submitFeedback`.
 * 4. `activities`: `NewActivityInput`, `getActivities`, `logActivity`, `deleteActivity`,
 *    `getImpactStats` and `computeImpactStats`.
 * 5. `registrations`: `Registration`, `CreateRegistrationInput`, `createRegistration` and
 *    `listRegistrations`.
 *
 * Each exported name is unique across the five modules, so the barrel is one flat namespace.
 */
export * from './client';
export * from './locations';
export * from './feedback';
export * from './activities';
export * from './registrations';
