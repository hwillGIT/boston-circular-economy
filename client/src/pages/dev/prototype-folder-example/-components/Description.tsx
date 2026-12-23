/**
 * @fileoverview Description.tsx
 *
 * A part that only the example uses. The dash in front of `-components` tells the router that
 * the folder holds no pages.
 */

/** Explains where experiments go. */
export function Description() {
  return (
    <p>
      As a convention for prototype development, we will place our prototypes in src/pages/dev/{'<prototype-name>'}/index.tsx. Components specific to a route live in the -components directory alongside that route's index.tsx.
    </p>
  )
}
