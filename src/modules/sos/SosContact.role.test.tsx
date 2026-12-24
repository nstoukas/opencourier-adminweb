// Spec 0108 (AC-7): the rider's emergency contact comes with the one SOS while it is open, for both roles, and the
// rider's account is never read for it.
import { askedFor, showAs } from '../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../test-utils/listPages'
import { screen } from '@testing-library/react'
import SosIncidentRoute from '../../pages/sos/[sosId]'

jest.mock('next/dynamic', () => () => () => null)

const incident = {
  id: 'sos-1',
  state: 'ACTIVE',
  courier: { id: 'courier-1', firstName: 'Nikos', lastName: 'K' },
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
}

beforeEach(() => {
  resetListPages()
  router.pathname = '/sos/[sosId]'
  router.query = { sosId: 'sos-1' }
  server.answers['couriers.getCourierById'] = () => ({ id: 'courier-1', firstName: 'Nikos', lastName: 'K' })
})
afterEach(() => jest.useRealTimers())

describe.each(['DISPATCHER', 'ADMIN'] as const)('the emergency contact on an SOS for %s (AC-7)', (role) => {
  async function show(more: object) {
    server.answers['sos.findOne'] = () => ({ ...incident, ...more })
    await showAs(role, SosIncidentRoute)
    await pass()
  }

  it('an open SOS shows the name and a number to call', async () => {
    await show({ emergencyContactName: 'Maria K', emergencyContactPhone: '+30 690 000 0001' })
    expect(screen.getByRole('heading', { name: 'Emergency contact' })).toBeInTheDocument()
    expect(screen.getByText('Maria K')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+30 690 000 0001' })).toHaveAttribute('href', 'tel:+306900000001')
    expect(askedFor().filter((call) => call.startsWith('courierAccount.'))).toEqual([])
  })

  it('a rider with none is said to have none', async () => {
    await show({ emergencyContactName: null, emergencyContactPhone: null })
    expect(screen.getByText('No emergency contact')).toBeInTheDocument()
  })

  it('a closed SOS shows no contact at all', async () => {
    await show({ state: 'CLOSED', closedAt: '2026-12-23T18:10:00.000Z', closedBy: 'Eleni', outcome: 'RIDER_SAFE' })
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Emergency contact' })).toBeNull()
    expect(screen.queryByText('No emergency contact')).toBeNull()
    expect(askedFor().filter((call) => call.startsWith('courierAccount.'))).toEqual([])
  })
})
