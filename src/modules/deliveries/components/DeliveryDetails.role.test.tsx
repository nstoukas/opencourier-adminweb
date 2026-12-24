// Spec 0108 (AC-8, AC-9, AC-10, AC-23): an order's page for a dispatcher and for an admin. The real page, store and RTK
// Query; only the server, the router and the frame are faked.
import { askedFor, showAs } from '../../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../../test-utils/listPages'
import { fireEvent, screen } from '@testing-library/react'
import DeliveryRoute from '../../../pages/deliveries/[deliveryId]'

jest.mock('next/dynamic', () => () => () => null)

const at = new Date('2026-12-23T17:00:00Z')
const order = {
  id: 'delivery-1',
  status: 'ACCEPTED',
  courierId: 'courier-1',
  currencyCode: 'EUR',
  orderTotalValue: 11204,
  baseFee: 200,
  distanceFee: 80,
  totalCompensation: 350,
  fee: 70,
  totalCost: 420,
  tips: 0,
  waitCharges: [{ createdAt: '2026-12-23T17:10:00.000Z', amount: 135, currencyCode: 'EUR' }],
  dropoffName: 'Giannis S.',
  deliveryTypes: [],
  pickupTypes: [],
  customerNotes: [],
  orderItems: [],
  createdAt: at,
  updatedAt: at,
}

beforeEach(() => {
  resetListPages()
  router.pathname = '/deliveries/[deliveryId]'
  router.query = { deliveryId: 'delivery-1' }
  server.answers['deliveries.getDelivery'] = () => order
  server.answers['deliveries.getDeliveryEvents'] = () => []
  server.answers['deliveries.getDeliveryIssues'] = () => []
  server.answers['deliveries.getDeliveryProductReports'] = () => []
  server.answers['removalRequests.listForDelivery'] = () => []
  server.answers['couriers.getManyCouriers'] = () => ({ data: [], pagination: { totalItems: 0, totalPages: 0 } })
  server.answers['complaints.deliveryRiders'] = () => [{ id: 'courier-1', name: 'Kostas Moped' }]
  server.answers['complaints.file'] = () => ({ id: 'complaint-7' })
})
afterEach(() => jest.useRealTimers())

async function showOrder(role: 'ADMIN' | 'DISPATCHER') {
  await showAs(role, DeliveryRoute)
  await pass()
}

async function fileAComplaint() {
  fireEvent.click(screen.getByRole('button', { name: 'File a complaint for a caller' }))
  await pass()
  fireEvent.click(screen.getAllByRole('radio')[0] as HTMLElement)
  fireEvent.change(screen.getByLabelText('What the caller said'), { target: { value: 'Maria called: rude.' } })
  fireEvent.click(screen.getByRole('button', { name: 'File the complaint' }))
  await pass()
}

describe('the messages to the restaurant’s system (AC-23)', () => {
  it('a dispatcher has no card and never asks for them, also after the polls', async () => {
    await showOrder('DISPATCHER')
    await pass(61_000)
    expect(askedFor()).not.toContain('deliveries.getDeliveryWebhookMessages')
  })

  it('an admin asks for them', async () => {
    await showOrder('ADMIN')
    expect(askedFor()).toContain('deliveries.getDeliveryWebhookMessages')
  })
})

describe('the amounts on an order (AC-10)', () => {
  it.each(['DISPATCHER', 'ADMIN'] as const)('%s sees the price, the rider pay and the restaurant charge', async (role) => {
    await showOrder(role)
    // What the customer pays, what the rider gets, what the restaurant was charged for a wait.
    for (const amount of ['€4.20', '€3.50', '€1.35']) {
      expect(screen.getAllByText(amount).length).toBeGreaterThan(0)
    }
    expect(askedFor().filter((call) => /^(partnerCharges|statements|timeWorked)\./.test(call))).toEqual([])
  })
})

describe('filing a complaint from an order (AC-9)', () => {
  it('a dispatcher files it, stays on the order and is told', async () => {
    await showOrder('DISPATCHER')
    await fileAComplaint()
    expect(server.asked('complaints.file')).toHaveLength(1)
    expect(screen.getAllByText(/Complaint filed/).length).toBeGreaterThan(0)
    expect(router.push).not.toHaveBeenCalled()
    expect(askedFor().filter((call) => /^complaints\.(list|get|decide|withdraw)$/.test(call))).toEqual([])
  })

  it('an admin is taken to the complaint', async () => {
    await showOrder('ADMIN')
    await fileAComplaint()
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/complaints/[complaintId]',
      query: { complaintId: 'complaint-7' },
    })
  })
})

describe('reassigning a rider reads only the dispatch settings (AC-8)', () => {
  it.each(['DISPATCHER', 'ADMIN'] as const)('%s', async (role) => {
    server.answers['config.getDispatchSettings'] = () => ({
      reassignmentPayoutPolicies: { HALF: 50 },
      reassignmentPayoutDefaultPolicy: 'HALF',
    })
    await showOrder(role)
    fireEvent.click(screen.getByRole('button', { name: 'Reassign Rider' }))
    await pass()
    expect(screen.getByRole('dialog')).toHaveTextContent('€1.75')
    expect(askedFor()).toContain('config.getDispatchSettings')
    expect(askedFor()).not.toContain('config.getInstanceConfig')
  })
})
