/**
 * Re-exports the public surface of the `fetch` layer in `lib/api/`.
 *
 * @remarks
 * Each `export *` re-exports one sibling module, in this order:
 *
 * 1. `client`: `API_BASE`, `REQUEST_ID_HEADER`, `PaginatedResponse`, `ApiError`, `requestIdOf`,
 *    `fetchJSON`, `NO_PROVIDER_LIST`, `isServiceMissing` and `healthCheck`.
 * 2. `locations`: `LocationFilters`, `getLocations`, `getAllLocations`, `getLocation`,
 *    `getNearbyLocations` and `geocodeZip`.
 * 3. `feedback`: `FeedbackKind`, `CreateFeedbackInput`, `FeedbackRecord` and `submitFeedback`.
 * 4. `activities`: `NewActivityInput`, `getActivities`, `logActivity`, `deleteActivity`,
 *    `getImpactStats` and `computeImpactStats`.
 * 5. `registrations`: `Registration`, `CreateRegistrationInput` and `createRegistration`.
 * 6. `repairRequests`: repair requests to clinics, for the visitor and for the clinic.
 * 7. `areaImpact`: visit outcomes and the totals of each ZIP code.
 *
 * Each exported name is unique across the seven modules, so the barrel is one flat namespace.
 */
export * from './client';
export * from './locations';
export * from './feedback';
export * from './activities';
export * from './registrations';
export * from './repairRequests';
export * from './areaImpact';
export * from './personas';
