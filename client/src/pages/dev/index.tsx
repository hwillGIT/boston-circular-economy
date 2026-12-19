import { createFileRoute, Link } from '@tanstack/react-router'

export const Route = createFileRoute('/dev/')({
  component: DevIndex,
})

// Vite expands the pattern at build time to one entry for each sibling folder that holds an
// `index.tsx`. The keys are the folder paths, and DevIndex reads only the keys.
const folderModules = import.meta.glob('./*/index.tsx')

/**
 * The index page of the development routes: a heading and a link to each sibling route folder.
 *
 * @remarks
 * 1. Names. Each key of `folderModules`, such as `./fuzzy-search/index.tsx`, loses its `./` prefix
 *    and its `/index.tsx` suffix.
 * 2. Order. The names sort in default string order.
 * 3. Links. Each name becomes a `Link` to `/dev/<name>/`. The cast to `'/dev'` satisfies the
 *    route types, which hold no path for a computed name.
 *
 * The page is the route `/dev/`, set by `Route` above.
 */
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
