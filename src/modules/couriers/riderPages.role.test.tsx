// Spec 0108 (AC-4, AC-6, AC-23): the riders' list and one rider's page, drawn for a dispatcher and for an admin.
// The real pages, store and RTK Query; only the server, the router and the frame are faked.
import { askedFor, showAs } from '../../test-utils/asRole'
import { fail, held, pass, resetListPages, router, server } from '../../test-utils/listPages'
import { fireEvent, screen } from '@testing-library/react'
import CouriersRoute from '../../pages/couriers'
import CourierRoute from '../../pages/couriers/[courierId]'

const ROLES = ['DISPATCHER', 'ADMIN'] as const

const rider = (more: object = {}) => ({
  id: 'courier-1',
  firstName: 'Kostas',
  lastName: 'Oikonomou',
  phoneNumber: '+306901234567',
  status: 'ONLINE',
  createdAt: new Date('2026-11-01T10:00:00Z'),
  updatedAt: new Date('2026-11-01T10:00:00Z'),
  ...more,
})

beforeEach(() => {
  resetListPages()
  server.answers['deliveries.getDeliveries'] = () => ({ data: [], pagination: { totalItems: 0, totalPages: 0 } })
})
afterEach(() => jest.useRealTimers())

async function showRider(role: (typeof ROLES)[number], more: object = {}) {
  router.pathname = '/couriers/[courierId]'
  router.query = { courierId: 'courier-1' }
  server.answers['couriers.getCourierById'] = () => rider(more)
  const shown = await showAs(role, CourierRoute)
  await pass()
  return shown
}

// What only an admin's page asks the server for.
const ADMINS_DATA = /^(courierAccount|statements|timeWorked)\./
// What only an admin's page draws.
const ADMINS_PARTS = ['Account', 'Account history', 'Statements', 'Time worked']

const offered = () => ({
  online: screen.queryByRole('button', { name: 'Set Online' }) !== null,
  offline: screen.queryByRole('button', { name: 'Set Offline' }) !== null,
})

describe("a rider's page for a dispatcher (AC-4, AC-23)", () => {
  it('AC-23: has no account, statements, time worked or password, and asks for none of them', async () => {
    await showRider('DISPATCHER')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Kostas Oikonomou')
    for (const name of ADMINS_PARTS) expect(screen.queryByRole('heading', { name })).toBeNull()
    for (const name of [/password/i, /^deactivate/i, /^edit/i]) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
    expect(askedFor().filter((call) => ADMINS_DATA.test(call))).toEqual([])
    // Still nothing after the page's 30 second poll.
    await pass(31_000)
    expect(askedFor().filter((call) => ADMINS_DATA.test(call))).toEqual([])
  })

  it('AC-23: the same page asks for all of them for an admin', async () => {
    await showRider('ADMIN')
    for (const name of ADMINS_PARTS) expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    expect(askedFor()).toEqual(
      expect.arrayContaining(['courierAccount.account', 'courierAccount.changes', 'statements.list']),
    )
    expect(askedFor().some((call) => call.startsWith('timeWorked.'))).toBe(true)
  })

  it('AC-4: shows the phone as a link to call, and the status', async () => {
    await showRider('DISPATCHER')
    expect(screen.getByRole('heading', { name: 'Status' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+306901234567' })).toHaveAttribute('href', 'tel:+306901234567')
  })
})

describe.each(ROLES)('Set Online and Set Offline for %s (AC-4)', (role) => {
  it.each([
    ['ONLINE', { online: false, offline: true }],
    ['OFFLINE', { online: true, offline: false }],
    ['LAST_CALL', { online: true, offline: true }],
  ])('a rider who is %s is offered only what would change that', async (status, expected) => {
    await showRider(role, { status })
    expect(offered()).toEqual(expected)
  })

  // AC-4: the date is said once on the page. An admin has it on the Account card, a dispatcher on the Status card.
  it('a deactivated rider is offered neither, and the page says since when', async () => {
    const deactivatedAt = new Date('2026-12-01T10:00:00Z')
    server.answers['courierAccount.account'] = () => ({ email: 'k@coop.gr', deactivatedAt })
    await showRider(role, { status: 'OFFLINE', deactivatedAt })
    expect(offered()).toEqual({ online: false, offline: false })
    // The DetailCard around the "Status" heading.
    const card = screen.getByRole('heading', { name: 'Status' }).closest('div')?.parentElement
    const line = card?.querySelector('p')?.textContent
    if (role === 'ADMIN') expect(line).toBe('Deactivated')
    else expect(line).toMatch(/^Deactivated on .*2026/)
    expect(screen.getAllByText(/Deactivated on .*2026/)).toHaveLength(1)
  })

  it('pressing Set Offline sends the status alone for this rider, and says it was done', async () => {
    await showRider(role)
    server.answers['couriers.setCourierStatus'] = () => rider({ status: 'OFFLINE' })
    fireEvent.click(screen.getByRole('button', { name: 'Set Offline' }))
    await pass()
    expect(server.asked('couriers.setCourierStatus')).toEqual([['courier-1', 'OFFLINE']])
    expect(screen.getAllByText('Kostas Oikonomou is Offline.').length).toBeGreaterThan(0)
    expect(server.asked('couriers.updateCourier')).toEqual([])
  })

  it('a second press while the first is on its way sends nothing more', async () => {
    await showRider(role, { status: 'OFFLINE' })
    server.answers['couriers.setCourierStatus'] = held().answer
    fireEvent.click(screen.getByRole('button', { name: 'Set Online' }))
    await pass()
    fireEvent.click(screen.getByRole('button', { name: 'Set Online' }))
    await pass()
    expect(server.asked('couriers.setCourierStatus')).toEqual([['courier-1', 'ONLINE']])
  })

  it('a change the server does not make is said in words', async () => {
    await showRider(role)
    server.answers['couriers.setCourierStatus'] = fail(500)
    fireEvent.click(screen.getByRole('button', { name: 'Set Offline' }))
    await pass()
    expect(screen.getAllByText('The status could not be changed. Try again.').length).toBeGreaterThan(0)
  })
})

describe("the riders' list (AC-23)", () => {
  beforeEach(() => {
    router.pathname = '/couriers'
    server.answers['couriers.getManyCouriers'] = () => ({
      data: [rider()],
      pagination: { totalItems: 1, page: 1, perPage: 10, totalPages: 1 },
    })
  })

  it('has no Add courier for a dispatcher', async () => {
    await showAs('DISPATCHER', CouriersRoute)
    expect(screen.getByText('Kostas Oikonomou')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /add courier/i })).toBeNull()
  })

  it('keeps Add courier for an admin', async () => {
    await showAs('ADMIN', CouriersRoute)
    expect(screen.getByRole('link', { name: /add courier/i })).toBeInTheDocument()
  })
})
