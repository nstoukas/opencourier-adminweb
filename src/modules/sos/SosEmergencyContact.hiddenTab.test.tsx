// Spec 0108 (AC-7), over rows 123 and 360: the emergency contact comes with the SOS, so it is asked for when the SOS is
// (every 10 s, also in a hidden tab, spec 0022) and the rider's account is not read at all. The real page over the real
// RTK Query; only the server is faked. listPages goes first: its fakes must be in place before the page loads.
import { fail, pass, resetListPages, server, showPage } from '../../test-utils/listPages'
import React from 'react'
import { act, screen } from '@testing-library/react'
import { SosIncidentDetails } from './SosIncidentDetails'

jest.mock('next/dynamic', () => () => () => <div data-testid="map" />)

const SOS_CALL = 'sos.findOne'
const asked = () => server.asked(SOS_CALL).length
const incident = (emergencyContactName: string) => () => ({
  id: 'sos-1',
  state: 'ACTIVE',
  courier: { id: 'c-1', firstName: 'Nikos', lastName: 'Kazantzakis' },
  deliveryId: null,
  startedAt: '2026-12-23T18:00:00.000Z',
  createdAt: '2026-12-23T18:00:00.000Z',
  safeAt: null,
  falseAlarmAt: null,
  closedAt: null,
  closedBy: null,
  outcome: null,
  note: null,
  pointsDeletedAt: null,
  points: [],
  emergencyContactName,
  emergencyContactPhone: '+30 694 000 0000',
})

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
  server.answers[SOS_CALL] = incident('Maria Papadopoulou')
})
afterEach(() => {
  // Takes the test's own value away, so jsdom's is back.
  delete (document as any).visibilityState
  jest.useRealTimers()
})

async function show() {
  await showPage(() => <SosIncidentDetails incidentId="sos-1" />)
  await pass()
}

describe('the emergency contact comes with the SOS (AC-7)', () => {
  it('shows it without ever reading the rider account', async () => {
    await show()

    expect(screen.getByText('Maria Papadopoulou')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+30 694 000 0000' })).toBeInTheDocument()
    await pass(30_000)
    expect(server.asked('courierAccount.account')).toHaveLength(0)
  })

  it('shows a changed contact at the next ask, also while the tab is hidden', async () => {
    await show()
    setTab('hidden')
    server.answers[SOS_CALL] = incident('Eleni Dimitriou')

    await pass(10_000)

    expect(screen.getByText('Eleni Dimitriou')).toBeInTheDocument()
  })

  it('keeps the contact on screen when a later ask fails', async () => {
    await show()
    server.answers[SOS_CALL] = fail(500)
    const before = asked()

    await pass(10_000)

    expect(asked()).toBeGreaterThan(before)
    expect(screen.getByText('Maria Papadopoulou')).toBeInTheDocument()
  })
})
