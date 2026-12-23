/// <reference types="vite/client" />
/**
 * @fileoverview env.d.ts
 *
 * Tells TypeScript which settings Vite hands to the site when it starts. Without this,
 * TypeScript would not know that they exist.
 */

/** The settings themselves. `VITE_API_URL` says where the server lives. */
interface ImportMetaEnv {
  readonly VITE_API_URL: string;
}

/** Connects those settings to `import.meta.env`, which is how the code reads them. */
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
