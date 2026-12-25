// Spec 0110 (AC-1, AC-5, AC-6, AC-7, AC-13): partnerChargeApi through the real Redux store, RTK Query and
// BackendAdminSdk (only fetch is faked). Verifies cache invalidation after waive, put back and correct — both
// when the server accepts and when it refuses — and real SDK 409 parsing for CHARGES_WAIVED vs alreadyBilled.
import { makeStore } from '@/redux/store'
import { deliveriesApi } from './deliveriesApi'
import { alreadyBilledIds, partnerChargeApi, waivedIds } from './partnerChargeApi'
import { FakeResponse, fakeServer, ok, refused } from '@/test-utils/fakeServer'

const server = fakeServer()

function setupStore() {
  const store = makeStore()
  // Set an auth token so prepareAdminSdk attaches it, as in a signed-in session.
  store.dispatch({ type: 'auth/setAccessToken', payload: 'admin-token' })
  return store
}

// Wait for RTK Query's microtask + invalidation-triggered refetches to settle.
async function flush() {
  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

describe('partnerChargeApi cache invalidation through the real store (spec 0110)', () => {
  const DELIVERY_PATH = '/api/admin/v1/deliveries/del-1'
  const EVENTS_PATH = '/api/admin/v1/deliveries/del-1/events'
  const MONTH_PATH = '/api/admin/v1/partner-charges/months/2026-11/partners/p-1'
  const PREVIEW_PATH = '/api/admin/v1/deliveries/del-1/cancellation-correction'

  function defaultReads(req: { method: string; path: string }) {
    if (req.method === 'GET' && req.path === DELIVERY_PATH) {
      return ok({ id: 'del-1', status: 'CANCELED', currencyCode: 'EUR' })
    }
    if (req.method === 'GET' && req.path === EVENTS_PATH) {
      return ok([])
    }
    if (req.method === 'GET' && req.path === MONTH_PATH) {
      return ok({ partner: { id: 'p-1', name: 'Nosh' }, month: '2026-11', charges: [], bills: [], totals: [] })
    }
    if (req.method === 'GET' && req.path === PREVIEW_PATH) {
      return ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })
    }
    return null
  }

  async function subscribeAll(store: ReturnType<typeof makeStore>) {
    const subs = [
      store.dispatch(deliveriesApi.endpoints.getDelivery.initiate({ id: 'del-1' }, { subscribe: true })),
      store.dispatch(deliveriesApi.endpoints.getDeliveryEvents.initiate({ deliveryId: 'del-1' }, { subscribe: true })),
      store.dispatch(
        partnerChargeApi.endpoints.getPartnerChargePartnerMonth.initiate(
          { month: '2026-11', partnerId: 'p-1' },
          { subscribe: true }
        )
      ),
      store.dispatch(
        partnerChargeApi.endpoints.getCancellationCorrection.initiate({ deliveryId: 'del-1' }, { subscribe: true })
      ),
    ]
    await Promise.all(subs)
    await flush()
    return () => subs.forEach((s) => s.unsubscribe())
  }

  it.each([
    [
      'waivePartnerCharge',
      'POST /api/admin/v1/partner-charges/ch-1/waive',
      (store: ReturnType<typeof makeStore>): Promise<{ data?: unknown; error?: unknown }> =>
        store.dispatch(partnerChargeApi.endpoints.waivePartnerCharge.initiate({ chargeId: 'ch-1', reason: 'Wrong' })),
      ok({ id: 'ch-1', waivedAt: '2026-12-25T10:00:00Z' }),
      refused(409, 'CHARGE_ON_BILL', 'This charge is on a bill. Undo that bill first.'),
    ],
    [
      'putBackPartnerCharge',
      'POST /api/admin/v1/partner-charges/ch-1/put-back',
      (store: ReturnType<typeof makeStore>): Promise<{ data?: unknown; error?: unknown }> =>
        store.dispatch(
          partnerChargeApi.endpoints.putBackPartnerCharge.initiate({ chargeId: 'ch-1', reason: 'Restored' })
        ),
      ok({ id: 'ch-1', waivedAt: null }),
      refused(409, 'CHARGE_PUT_BACK_TOO_LATE', 'A waived charge can be put back for 30 days. They have passed.'),
    ],
    [
      'correctCancellation',
      'POST /api/admin/v1/deliveries/del-1/cancellation-correction',
      (store: ReturnType<typeof makeStore>): Promise<{ data?: unknown; error?: unknown }> =>
        store.dispatch(
          partnerChargeApi.endpoints.correctCancellation.initiate({
            deliveryId: 'del-1',
            from: 'RESTAURANT',
            to: 'CUSTOMER',
            chargeEffect: 'WAIVED',
            reason: 'Customer cancelled',
          })
        ),
      ok({ cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED' }),
      refused(409, 'CORRECTION_CHANGED', 'This order or its charge just changed, so nothing was saved. Look again.'),
    ],
  ] as const)(
    '%s refetches delivery, events, charges, and correction preview after both success and a 409 refusal',
    async (_name, mutationLine, runMutation, successResponse, refusalResponse) => {
      for (const [outcome, response] of [
        ['success', successResponse],
        ['refusal', refusalResponse],
      ] as const) {
        server.sent.length = 0
        server.answer = (req) => {
          const read = defaultReads(req)
          if (read) return read
          if (`${req.method} ${req.path}` === mutationLine) return response
          return ok({})
        }

        const store = setupStore()
        const unsubscribe = await subscribeAll(store)

        expect(server.count(`GET ${DELIVERY_PATH}`)).toBe(1)
        expect(server.count(`GET ${EVENTS_PATH}`)).toBe(1)
        expect(server.count(`GET ${MONTH_PATH}`)).toBe(1)
        expect(server.count(`GET ${PREVIEW_PATH}`)).toBe(1)

        const result = await runMutation(store)
        await flush()

        if (outcome === 'success') {
          expect('data' in result && result.data).toBeDefined()
        } else {
          expect('error' in result && result.error).toBeDefined()
        }

        expect(server.count(mutationLine)).toBe(1)
        expect(server.count(`GET ${DELIVERY_PATH}`)).toBe(2)
        expect(server.count(`GET ${EVENTS_PATH}`)).toBe(2)
        expect(server.count(`GET ${MONTH_PATH}`)).toBe(2)
        expect(server.count(`GET ${PREVIEW_PATH}`)).toBe(2)

        unsubscribe()
      }
    }
  )

  it('parses 409 CHARGES_WAIVED vs alreadyBilled through createPartnerBill in the real store (AC-13)', async () => {
    const store = setupStore()

    server.answer = () =>
      new FakeResponse(
        JSON.stringify({
          error: true,
          result: [{ code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['c-w'] }],
        }),
        { status: 409 }
      )
    const waivedResult = await store.dispatch(
      partnerChargeApi.endpoints.createPartnerBill.initiate({
        partnerId: 'p-1',
        month: '2026-11',
        chargeIds: ['c-w'],
      })
    )
    const waivedErr = 'error' in waivedResult ? waivedResult.error : undefined
    expect(waivedIds(waivedErr)).toEqual(['c-w'])
    expect(alreadyBilledIds(waivedErr)).toBeNull()

    server.answer = () =>
      new FakeResponse(
        JSON.stringify({
          error: true,
          result: [
            {
              code: 'UNIQUE_CONSTRAINT',
              message: 'Some of these charges are already billed.',
              statusCode: 409,
              alreadyBilled: ['c-b'],
            },
          ],
        }),
        { status: 409 }
      )
    const billedResult = await store.dispatch(
      partnerChargeApi.endpoints.createPartnerBill.initiate({
        partnerId: 'p-1',
        month: '2026-11',
        chargeIds: ['c-b'],
      })
    )
    const billedErr = 'error' in billedResult ? billedResult.error : undefined
    expect(waivedIds(billedErr)).toBeNull()
    expect(alreadyBilledIds(billedErr)).toEqual(['c-b'])
  })

  it.each([
    [
      'createPartnerBill',
      'POST /api/admin/v1/partner-bills',
      (store: ReturnType<typeof makeStore>): Promise<{ data?: unknown; error?: unknown }> =>
        store.dispatch(
          partnerChargeApi.endpoints.createPartnerBill.initiate({
            partnerId: 'p-1',
            month: '2026-11',
            chargeIds: ['ch-1'],
          })
        ),
    ],
    [
      'undoPartnerBill',
      'POST /api/admin/v1/partner-bills/bill-1/undo',
      (store: ReturnType<typeof makeStore>): Promise<{ data?: unknown; error?: unknown }> =>
        store.dispatch(
          partnerChargeApi.endpoints.undoPartnerBill.initiate({
            billId: 'bill-1',
            reason: 'Wrong bill',
          })
        ),
    ],
  ] as const)(
    '%s refetches a subscribed getDelivery query so the order page updates its bill link (AC-6)',
    async (_name, mutationLine, runMutation) => {
      server.sent.length = 0
      server.answer = (req) => {
        const read = defaultReads(req)
        if (read) return read
        if (`${req.method} ${req.path}` === mutationLine) return ok({ id: 'bill-1' })
        return ok({})
      }

      const store = setupStore()
      const unsubscribe = await subscribeAll(store)

      expect(server.count(`GET ${DELIVERY_PATH}`)).toBe(1)
      expect(server.count(`GET ${MONTH_PATH}`)).toBe(1)
      expect(server.count(`GET ${PREVIEW_PATH}`)).toBe(1)

      const result = await runMutation(store)
      await flush()

      expect('data' in result && result.data).toBeDefined()
      expect(server.count(mutationLine)).toBe(1)
      expect(server.count(`GET ${DELIVERY_PATH}`)).toBe(2)
      expect(server.count(`GET ${MONTH_PATH}`)).toBe(2)
      expect(server.count(`GET ${PREVIEW_PATH}`)).toBe(2)

      unsubscribe()
    }
  )
})
