/**
 * @fileoverview index.tsx
 *
 * An early version of the "repair or reuse?" question. The choice stays on this page and is not
 * used anywhere else yet.
 */

import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'

/** Puts this page at `/decide/service-type`. */
export const Route = createFileRoute('/decide/service-type/')({
  component: ServiceTypePage,
})

/** The two answers. */
const SERVICE_TYPES = [
  {
    value: 'repair',
    title: 'Repair',
    description: 'Fix your item or learn skills? Find service providers.',
  },
  {
    value: 'reuse',
    title: 'Reuse',
    description: 'Get, buy, or donate items? Find nearby locations.',
  },
] as const

/** One of those two answers. */
type ServiceType = (typeof SERVICE_TYPES)[number]['value']

/** Draws the page and remembers the choice while it is open. */
function ServiceTypePage() {
  // `null` means that nothing has been chosen yet.
  const [serviceType, setServiceType] = useState<ServiceType | null>(null)

  return (
    <main>
      <h1>Service type</h1>
      <YouChoose value={serviceType} onChange={setServiceType} />
    </main>
  )
}

/** What the question needs. */
type YouChooseProps = {
  /** The current choice, or nothing yet. */
  value: ServiceType | null
  /** Runs when the visitor chooses. */
  onChange: (value: ServiceType) => void
}

/** Draws the two answers as radio buttons. */
function YouChoose({ value, onChange }: YouChooseProps) {
  return (
    <section aria-labelledby="you-choose-heading">
      <h2 id="you-choose-heading">You choose</h2>
      <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend>
          Select the service type if you know what you want to do with your item(s).
        </legend>
        {SERVICE_TYPES.map(({ value: optionValue, title, description }) => (
          <label
            key={optionValue}
            style={{
              display: 'block',
              border: '1px solid #ccc',
              padding: '1rem',
              marginTop : '1rem',
            }}
          >
            <input
              type="radio"
              name="service-type"
              value={optionValue}
              checked={value === optionValue}
              onChange={() => onChange(optionValue)}
            />{' '}
            <strong>{title}</strong>
            <span style={{ display: 'block' }}>{description}</span>
          </label>
        ))}
      </fieldset>
    </section>
  )
}
