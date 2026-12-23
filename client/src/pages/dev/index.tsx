/**
 * @fileoverview index.tsx
 *
 * A list of the team's experiments. Trying an idea here first keeps it away from visitors until
 * it is ready.
 */

import { createFileRoute, Link } from '@tanstack/react-router'

/** Puts this page at `/dev`. */
export const Route = createFileRoute('/dev/')({
  component: DevIndex,
})

/** Finds every folder next to this file. A new experiment shows up in the list by itself. */
const folderModules = import.meta.glob('./*/index.tsx')

/** Draws the list, with a link to each experiment. */
function DevIndex() {
  const prototypes = Object.keys(folderModules)
    .map((path) => path.replace(/^\.\//, '').replace(/\/index\.tsx$/, ''))
    .sort()

  return (
    <main>
      <h1>Dev Prototypes</h1>
      <div className="dev-index" style={{ textAlign: 'left' }}>
        <ul style={{ paddingLeft: '1.25rem', margin: '0.25rem 0' }}>
          {prototypes.map((name) => (
            <li key={name}>
              <Link to={`/dev/${name}/` as '/dev'}>{name}</Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
