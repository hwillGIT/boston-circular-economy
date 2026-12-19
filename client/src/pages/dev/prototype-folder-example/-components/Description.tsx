/**
 * Renders a paragraph that states where development routes and their route-local components live.
 *
 * @remarks
 * A development route sits in `src/pages/dev/<name>/index.tsx`. A component that only that route
 * uses sits in the `-components` folder beside the `index.tsx`. The leading `-` makes the router
 * ignore the folder, which the `routeFileIgnorePrefix` of the route generator sets.
 */
export function Description() {
  return (
    <p>
      As a convention for prototype development, we will place our prototypes in src/pages/dev/{'<prototype-name>'}/index.tsx. Components specific to a route live in the -components directory alongside that route's index.tsx.
    </p>
  )
}
