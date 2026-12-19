/**
 * Serves the names of `lib/api/index.ts` under the one import path `lib/api`.
 *
 * @remarks
 * 1. `export * from './api/index'` forwards each name that `api/index.ts` exports.
 * 2. An import of `lib/api` and an import of `lib/api/index` receive the same names.
 */

export * from './api/index';
