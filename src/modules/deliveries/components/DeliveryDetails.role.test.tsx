// Spec 0108 (AC-8, AC-9, AC-10, AC-23): an order's page for a dispatcher and for an admin. The real page, store and RTK
// Query; only the server, the router and the frame are faked.
import { askedFor, showAs } from '../../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../../test-utils/listPages'
import { fireEvent, screen, within } from '@testing-library/react'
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

describe('cancellation correction and charge waivers by role (spec 0110, AC-15)', () => {
  const cancelledForDispatcher = {
    ...order,
    status: 'CANCELED',
    partnerId: 'partner-1',
    cancelledAt: new Date('2026-12-23T17:05:00Z'),
    cancelledBy: 'CUSTOMER',
    cancelledFromStatus: 'ACCEPTED',
    payments: [],
    charges: [
      {
        reason: 'CANCELLATION',
        amount: 420,
        currencyCode: 'EUR',
        createdAt: '2026-12-23T17:05:00.000Z',
        waivedAt: '2026-12-23T17:20:00.000Z',
        waivedByLabel: 'Maria P.',
      },
    ],
  }
  const cancelledForAdmin = {
    ...cancelledForDispatcher,
    charges: [
      {
        ...cancelledForDispatcher.charges[0],
        id: 'ch-1',
        waiveReason: 'Admin internal reason',
        bill: null,
        putBackRefusal: null,
      },
    ],
  }

  it('a dispatcher sees no Correct, Waive or Put back button and never asks for the correction preview, but sees the corrected value and crossed-out charge with who and when and no reason', async () => {
    server.answers['deliveries.getDelivery'] = () => cancelledForDispatcher
    await showOrder('DISPATCHER')
    await pass(61_000)

    expect(askedFor()).not.toContain('partnerCharges.cancellationCorrection')
    expect(screen.queryByRole('button', { name: 'Correct who cancelled' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Waive/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Put back/ })).toBeNull()

    const cancelCard = screen.getByRole('heading', { level: 2, name: 'Cancellation' }).closest('.bg-card') as HTMLElement
    expect(within(cancelCard).getByText('Who asked').nextElementSibling?.textContent).toBe('The customer')
    expect(within(cancelCard).getByText(/€4\.20/)).toHaveClass('line-through')
    expect(within(cancelCard).getByText(/^Waived by Maria P\., /)).toBeInTheDocument()
    expect(within(cancelCard).queryByText(/Admin internal reason/)).toBeNull()
    expect(within(cancelCard).queryByText(/text erased/i)).toBeNull()
  })

  it('an admin asks for the correction preview and sees Correct who cancelled and Put back buttons', async () => {
    server.answers['deliveries.getDelivery'] = () => cancelledForAdmin
    server.answers['partnerCharges.cancellationCorrection'] = () => ({
      cancelledBy: 'CUSTOMER',
      blocked: null,
      choices: [
        { cancelledBy: 'RESTAURANT', chargeEffect: 'PUT_BACK', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    })
    await showOrder('ADMIN')

    expect(askedFor()).toContain('partnerCharges.cancellationCorrection')
    expect(screen.getByRole('button', { name: 'Correct who cancelled' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Put back/ })).toBeInTheDocument()
    expect(screen.getByText(/Admin internal reason/)).toBeInTheDocument()
  })
})
