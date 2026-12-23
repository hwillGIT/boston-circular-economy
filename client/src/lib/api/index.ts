/**
 * @fileoverview index.ts
 *
 * Think of this file as a reception counter. A page asks here for anything to do with the
 * server and does not need to know which file in this folder does the work, so we can move
 * things around behind the counter.
 */

/**
 * Each line passes on everything from one file. Two files must not use the same name for different
 * things, because everything ends up on the same counter.
 */
export * from './client';
export * from './locations';
export * from './feedback';
export * from './activities';
export * from './registrations';
export * from './repairRequests';
export * from './areaImpact';
export * from './personas';
