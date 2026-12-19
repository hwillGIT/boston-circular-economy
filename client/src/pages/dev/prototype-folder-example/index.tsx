import { createFileRoute } from '@tanstack/react-router'
import { Description } from './-components/Description'

export const Route = createFileRoute('/dev/prototype-folder-example/')({
  component: PrototypeExample,
})

/**
 * Renders the page of this folder: a heading and the `Description` component.
 *
 * @remarks
 * `Route` above registers the page as the route that matches the folder name. The page layout is a
 * `main` element with an `h1` and the `Description` paragraph.
 */
function PrototypeExample() {
  return (
    <main>
      <h1>Prototype Example</h1>
      <Description />
    </main>
  )
}
