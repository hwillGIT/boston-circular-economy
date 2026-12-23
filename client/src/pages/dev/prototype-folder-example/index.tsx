/**
 * @fileoverview index.tsx
 *
 * An example of how to set up an experiment. Copy this folder to start your own.
 */

import { createFileRoute } from '@tanstack/react-router'
import { Description } from './-components/Description'

/** Puts this page at `/dev/prototype-folder-example`. */
export const Route = createFileRoute('/dev/prototype-folder-example/')({
  component: PrototypeExample,
})

/** Draws the example, using a part from its own `-components` folder. */
function PrototypeExample() {
  return (
    <main>
      <h1>Prototype Example</h1>
      <Description />
    </main>
  )
}
