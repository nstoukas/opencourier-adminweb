// Row 360: the emergency contact on an open SOS is asked for every 10 s only while the browser tab is in front, so a
// forgotten tab does not use up the request limit. The real card over the real RTK Query; only the server is faked.
// listPages goes first: its fakes must be in place before the card loads.
import { fail, pass, resetListPages, server, showPage } from '../../test-utils/listPages'
import React from 'react'
import { act, screen } from '@testing-library/react'
import { SosEmergencyContact } from './SosEmergencyContact'

const ACCOUNT_CALL = 'courierAccount.account'
const contact = (emergencyContactName: string) => () => ({ emergencyContactName, emergencyContactPhone: '+30 694 000 0000' })
const timesAsked = () => server.asked(ACCOUNT_CALL).length

// What the browser does when the tab goes behind another one or comes back.
function setTab(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

beforeEach(() => {
  resetListPages()
  setTab('visible')
  server.answers[ACCOUNT_CALL] = contact('Maria Papadopoulou')
})
afterEach(() => {
  // Takes the test's own value away, so jsdom's is back.
  delete (document as any).visibilityState
  jest.useRealTimers()
})

const show = () => showPage(() => <SosEmergencyContact courierId="c-volos-42" />)

describe('the emergency contact and a hidden tab (row 360)', () => {
  it('asks every 10 s while the tab is visible', async () => {
    await show()
    expect(timesAsked()).toBe(1)

    await pass(9_000)
    expect(timesAsked()).toBe(1)
    await pass(1_000)
    expect(timesAsked()).toBe(2)
    await pass(20_000)
    expect(timesAsked()).toBe(4)
  })

  it('stops while the tab is hidden, and keeps the loaded contact on screen', async () => {
    await show()
    setTab('hidden')

    await pass(5 * 60_000)

    expect(timesAsked()).toBe(1)
    expect(screen.getByText('Maria Papadopoulou')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+30 694 000 0000' })).toBeInTheDocument()
  })

  it('starts again when the tab comes back, and shows a contact changed meanwhile', async () => {
    await show()
    setTab('hidden')
    await pass(60_000)
    server.answers[ACCOUNT_CALL] = contact('Eleni Dimitriou')

    setTab('visible')
    // The old one stays until the new one is here, never "Loading…".
    expect(screen.getByText('Maria Papadopoulou')).toBeInTheDocument()
    await pass(10_000)

    expect(timesAsked()).toBeGreaterThan(1)
    expect(screen.getByText('Eleni Dimitriou')).toBeInTheDocument()
    const asked = timesAsked()
    await pass(20_000)
    expect(timesAsked()).toBe(asked + 2)
  })

  it('keeps the contact when the first ask after coming back fails', async () => {
    await show()
    setTab('hidden')
    await pass(60_000)
    server.answers[ACCOUNT_CALL] = fail(500)

    setTab('visible')
    await pass(10_000)

    expect(timesAsked()).toBeGreaterThan(1)
    expect(screen.getByText('Maria Papadopoulou')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
