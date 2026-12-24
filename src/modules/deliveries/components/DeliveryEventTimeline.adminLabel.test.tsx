// Spec 0107 (AC-7, AC-8): the "who" line of a delivery's history names the admin behind an act, and behind what the act
// set off. The real store and SDK over a fake `fetch`, so an answer without the field (an older backend) is read as one.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { DeliveryEventTimeline } from './DeliveryEventTimeline'
import { createI18n } from '../../../i18n/createI18n'
import { makeStore } from '../../../redux/store'

const MARIA = 'Maria (maria@coop.test)'
const originalFetch = global.fetch
afterEach(() => {
  global.fetch = originalFetch
})

function show(events: Record<string, unknown>[], language: 'en' | 'el' = 'en') {
  const body = events.map((event, index) => ({
    id: `e${index}`,
    type: 'CANCELED',
    eventSource: 'OPENCOURIER',
    oldStatus: 'DISPATCHED',
    newStatus: 'CANCELED',
    transitionSuccessful: true,
    message: null,
    messageCode: null,
    messageParams: null,
    createdAt: '2026-12-23T10:05:00.000Z',
    occurredAt: '2026-12-23T10:05:00.000Z',
    courierId: null,
    ...event,
  }))
  const answer = {
    status: 200,
    ok: true,
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(body),
    clone: () => answer,
  }
  global.fetch = jest.fn().mockResolvedValue(answer) as unknown as typeof fetch
  render(
    <Provider store={makeStore()}>
      <I18nextProvider i18n={createI18n(language)}>
        <DeliveryEventTimeline deliveryId="d-1" />
      </I18nextProvider>
    </Provider>
  )
}
const rows = async () => screen.findAllByTestId('delivery-event-row')

describe('who did it, on the delivery\'s history (AC-7)', () => {
  it.each([
    ['en', 'ADMIN', `Admin · ${MARIA} · OpenCourier`],
    ['en', 'SYSTEM', `System · set off by ${MARIA} · OpenCourier`],
    ['el', 'ADMIN', `Διαχειριστής · ${MARIA} · OpenCourier`],
    ['el', 'SYSTEM', `Σύστημα · με ενέργεια: ${MARIA} · OpenCourier`],
  ] as const)('%s, %s: "%s"', async (language, actor, words) => {
    show([{ actor, adminLabel: MARIA }], language)
    expect(await screen.findByText(words)).toBeInTheDocument()
  })

  it('a cancel and the payment it set off name the same admin, each in its own words', async () => {
    show([
      { actor: 'ADMIN', adminLabel: MARIA },
      { type: 'COURIER_PAID_FOR_CANCELLATION', actor: 'SYSTEM', adminLabel: MARIA },
    ])
    const [cancel, payment] = await rows()
    expect(cancel).toHaveTextContent(`Admin · ${MARIA} · OpenCourier`)
    expect(cancel).not.toHaveTextContent('set off by')
    expect(payment).toHaveTextContent(`System · set off by ${MARIA} · OpenCourier`)
  })

  it('a label with signs in it is shown as it is', async () => {
    show([{ actor: 'SYSTEM', adminLabel: "D'Arcy & Co <x> (d@coop.test)" }])
    expect(await screen.findByText("System · set off by D'Arcy & Co <x> (d@coop.test) · OpenCourier")).toBeInTheDocument()
  })
})

describe('events with no name read as before (AC-8)', () => {
  const NAMELESS: [string, Record<string, unknown>][] = [
    ['null', { adminLabel: null }],
    ['missing', {}],
  ]
  it.each(NAMELESS)('adminLabel %s, in both languages', async (_, label) => {
    const events = [
      { actor: 'ADMIN', ...label },
      { actor: 'SYSTEM', ...label },
      { actor: 'COURIER', ...label },
      { actor: 'PARTNER', eventSource: 'PARTNER_APP', ...label },
    ]
    show(events)
    for (const words of ['Admin · OpenCourier', 'System · OpenCourier', 'Courier · OpenCourier', 'Partner · Partner app']) {
      expect(await screen.findByText(words)).toBeInTheDocument()
    }
    show(events, 'el')
    for (const words of [
      'Διαχειριστής · OpenCourier',
      'Σύστημα · OpenCourier',
      'Διανομέας · OpenCourier',
      'Κατάστημα · Εφαρμογή καταστήματος',
    ]) {
      expect(await screen.findByText(words)).toBeInTheDocument()
    }
    expect(document.body.textContent).not.toMatch(/null|undefined|set off by|με ενέργεια/)
  })

  it('an older sentence that holds a name keeps it', async () => {
    show([{ actor: 'ADMIN', message: 'Admin Maria accepted for the rider' }])
    expect(await screen.findByText('Admin Maria accepted for the rider')).toBeInTheDocument()
    expect(screen.getByText('Admin · OpenCourier')).toBeInTheDocument()
  })
})
