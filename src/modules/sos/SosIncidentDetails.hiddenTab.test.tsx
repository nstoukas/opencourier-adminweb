// Row 360: on an open SOS the rider's record (the Call button's phone) is asked for every 10 s only while the browser
// tab is in front, but the SOS itself also in a hidden one. The real page over the real RTK Query; only the server and
// the map are faked. listPages goes first: its fakes must be in place before the page loads.
import { pass, resetListPages, server, showPage } from '../../test-utils/listPages'
import React from 'react'
import { act, screen } from '@testing-library/react'
import { SosIncidentDetails } from './SosIncidentDetails'

jest.mock('next/dynamic', () => () => () => <div data-testid="map" />)
// It asks on its own and has its own tests.
jest.mock('./SosEmergencyContact', () => ({ SosEmergencyContact: () => null }))

const SOS_CALL = 'sos.findOne'
const RIDER_CALL = 'couriers.getCourierById'
const asked = (name: string) => server.asked(name).length

const incident = (state: string) => () => ({
  id: 'sos-1',
  state,
  courier: { id: 'c-1', firstName: 'Nikos', lastName: 'Kazantzakis' },
  deliveryId: null,
  startedAt: '2026-12-23T18:00:00.000Z',
  createdAt: '2026-12-23T18:00:00.000Z',
  safeAt: null,
  falseAlarmAt: null,
  closedAt: state === 'CLOSED' ? '2026-12-23T18:14:30.000Z' : null,
  closedBy: null,
  outcome: null,
  note: null,
  pointsDeletedAt: null,
  points: [],
})
const rider = (phoneNumber: string) => () => ({ id: 'c-1', firstName: 'Nikos', lastName: 'Kazantzakis', phoneNumber })
const callLink = () => screen.getByRole('link', { name: 'Call Nikos' })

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
  server.answers[SOS_CALL] = incident('ACTIVE')
  server.answers[RIDER_CALL] = rider('+30 690 000 0001')
})
afterEach(() => {
  // Takes the test's own value away, so jsdom's is back.
  delete (document as any).visibilityState
  jest.useRealTimers()
})

async function show() {
  await showPage(() => <SosIncidentDetails incidentId="sos-1" />)
  // The rider is asked for once the SOS has said who it is.
  await pass()
  expect(asked(SOS_CALL)).toBe(1)
  expect(asked(RIDER_CALL)).toBe(1)
}

describe('an open SOS and a hidden tab (row 360)', () => {
  it('asks for the SOS and the rider every 10 s while the tab is visible', async () => {
    await show()

    await pass(60_000)

    expect(asked(SOS_CALL)).toBe(7)
    expect(asked(RIDER_CALL)).toBe(7)
  })

  it('hidden: goes on asking for the SOS, stops asking for the rider, and keeps Call', async () => {
    await show()
    setTab('hidden')

    await pass(60_000)

    expect(asked(SOS_CALL)).toBe(7)
    expect(asked(RIDER_CALL)).toBe(1)
    expect(callLink()).toHaveAttribute('href', 'tel:+306900000001')
  })

  it('hidden: an SOS closed elsewhere shows as closed without the tab coming back', async () => {
    await show()
    setTab('hidden')
    server.answers[SOS_CALL] = incident('CLOSED')

    await pass(10_000)

    expect(screen.queryByRole('button', { name: 'Close SOS' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Call Nikos' })).toBeNull()
  })

  it('asks for the rider again once the tab is back, and Call takes the new phone', async () => {
    await show()
    setTab('hidden')
    await pass(60_000)
    server.answers[RIDER_CALL] = rider('+30 690 000 0002')

    setTab('visible')
    expect(callLink()).toHaveAttribute('href', 'tel:+306900000001')
    await pass(10_000)

    expect(callLink()).toHaveAttribute('href', 'tel:+306900000002')
    const before = asked(RIDER_CALL)
    await pass(20_000)
    expect(asked(RIDER_CALL)).toBe(before + 2)
  })
})
