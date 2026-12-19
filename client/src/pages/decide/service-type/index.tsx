import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'

/**
 * Route `/decide/service-type/`. Renders a radio group with two service types, `repair` and `reuse`.
 *
 * @remarks
 * Steps in the order the page runs them:
 *
 * 1. `ServiceTypePage` starts with `serviceType` as `null`, so no radio is checked.
 * 2. `YouChoose` renders one radio for each entry of `SERVICE_TYPES`.
 * 3. A change on a radio calls `onChange` with the value of that entry, and `ServiceTypePage` stores it.
 * 4. The radio whose value equals `serviceType` renders checked.
 *
 * The selection lives in the component state of `ServiceTypePage`. The page writes nothing to the
 * stored journey or to the URL and navigates nowhere.
 */
export const Route = createFileRoute('/decide/service-type/')({
  component: ServiceTypePage,
})

/** The two selectable service types. Each entry gives the radio value, its title, and its description. */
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

/** The union of the `value` fields in `SERVICE_TYPES`: `'repair' | 'reuse'`. */
type ServiceType = (typeof SERVICE_TYPES)[number]['value']

function ServiceTypePage() {
  // Step 1: `null` means that no service type is selected.
  const [serviceType, setServiceType] = useState<ServiceType | null>(null)

  return (
    <main>
      <h1>Service type</h1>
      <YouChoose value={serviceType} onChange={setServiceType} />
    </main>
  )
}

/**
 * Props of `YouChoose`.
 *
 * `value` is the selected service type, or `null` while none is selected. `onChange` receives the
 * value of a radio when the visitor selects it.
 */
type YouChooseProps = {
  value: ServiceType | null
  onChange: (value: ServiceType) => void
}

/** Fieldset of radios, one for each entry of `SERVICE_TYPES` (steps 2 to 4). */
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
