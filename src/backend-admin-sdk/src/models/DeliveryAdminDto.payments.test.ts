import { DeliveryAdminDtoFromJSON, DeliveryAdminDtoToJSON } from './DeliveryAdminDto'

// Row 253 (and the review's ruling): the hand edited SDK reads `payments` and `charges` from the get by id
// answer, and leaves them undefined when the answer has none, so the Cancellation card can tell an
// answer that did not send them ("not known") from empty lists ("nothing moved").
describe('DeliveryAdminDto payments and charges (row 253)', () => {
  // The smallest delivery JSON the serializers accept: the date fields they convert must be present.
  const baseJson = {
    id: 'del-253',
    status: 'CANCELED',
    pickupReadyAt: '2026-12-13T10:00:00.000Z',
    pickupDeadlineAt: '2026-12-13T10:30:00.000Z',
    dropoffReadyAt: '2026-12-13T10:15:00.000Z',
    dropoffEta: null,
    dropoffDeadlineAt: '2026-12-13T10:45:00.000Z',
    createdAt: '2026-12-13T09:55:00.000Z',
  }
  const payments = [
    {
      reason: 'REASSIGNMENT',
      amount: 150,
      currencyCode: 'EUR',
      courierId: 'courier-1',
      courierName: 'Maria',
      settledAt: null,
      createdAt: '2026-12-13T09:40:00.000Z',
    },
  ]
  const charges = [{ reason: 'SPLIT_LEG', amount: 400, currencyCode: 'EUR', createdAt: '2026-12-13T09:30:00.000Z' }]

  it('reads both lists as sent', () => {
    const dto = DeliveryAdminDtoFromJSON({ ...baseJson, payments, charges })
    expect(dto.payments).toEqual(payments)
    expect(dto.charges).toEqual(charges)
  })

  it('leaves both undefined (never []) when the answer does not carry them', () => {
    const dto = DeliveryAdminDtoFromJSON(baseJson)
    expect(dto.payments).toBeUndefined()
    expect(dto.charges).toBeUndefined()
  })

  it('keeps empty lists as empty lists, distinct from not sent', () => {
    const dto = DeliveryAdminDtoFromJSON({ ...baseJson, payments: [], charges: [] })
    expect(dto.payments).toEqual([])
    expect(dto.charges).toEqual([])
  })

  it('writes both lists back in ToJSON', () => {
    const json = DeliveryAdminDtoToJSON(DeliveryAdminDtoFromJSON({ ...baseJson, payments, charges }))
    expect(json.payments).toEqual(payments)
    expect(json.charges).toEqual(charges)
  })
})

// Row 420 (review finding 1): the order page's charges carry waivedCause from the server so the
// Cancellation card can tell an app-waived split leg (LEG_ENDED) from an admin or correction waiver.
describe('DeliveryAdminDto charge waivedCause (row 420, finding 1)', () => {
  const baseJson = {
    id: 'del-420',
    status: 'CANCELED',
    pickupReadyAt: '2026-12-20T10:00:00.000Z',
    pickupDeadlineAt: '2026-12-20T10:30:00.000Z',
    dropoffReadyAt: '2026-12-20T10:15:00.000Z',
    dropoffEta: null,
    dropoffDeadlineAt: '2026-12-20T10:45:00.000Z',
    createdAt: '2026-12-20T09:55:00.000Z',
  }

  it('keeps waivedCause on each charge for LEG_ENDED (admin and dispatcher shapes), ADMIN, CORRECTION, null, and older servers', () => {
    const charges = [
      // Admin shape for a split leg charge waived by the app.
      {
        id: 'ch-leg-ended-admin',
        reason: 'SPLIT_LEG',
        amount: 450,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:30:00.000Z',
        waivedAt: '2026-12-21T10:00:00.000Z',
        waivedCause: 'LEG_ENDED',
        waivedByLabel: null,
        waiveReason: null,
        bill: null,
        putBackRefusal: null,
      },
      // Dispatcher shape: server omits id, waiveReason, bill, and putBackRefusal, but sends waivedCause.
      {
        reason: 'SPLIT_LEG',
        amount: 350,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:35:00.000Z',
        waivedAt: '2026-12-21T10:05:00.000Z',
        waivedCause: 'LEG_ENDED',
        waivedByLabel: null,
      },
      {
        id: 'ch-admin',
        reason: 'WAITING',
        amount: 200,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:40:00.000Z',
        waivedAt: '2026-12-21T10:10:00.000Z',
        waivedCause: 'ADMIN',
        waivedByLabel: 'Maria P.',
        waiveReason: 'Co-op delay',
        bill: null,
        putBackRefusal: null,
      },
      {
        id: 'ch-correction',
        reason: 'CANCELLATION',
        amount: 500,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:45:00.000Z',
        waivedAt: '2026-12-21T10:15:00.000Z',
        waivedCause: 'CORRECTION',
        waivedByLabel: 'Nikos K.',
        waiveReason: null,
        bill: null,
        putBackRefusal: 'CHARGE_FOLLOWS_CANCELLATION',
      },
      // Counting (unwaived) charge with waivedCause: null.
      {
        id: 'ch-counting',
        reason: 'REMOVAL',
        amount: 300,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:50:00.000Z',
        waivedAt: null,
        waivedCause: null,
        waivedByLabel: null,
        waiveReason: null,
        bill: null,
        putBackRefusal: 'CHARGE_NOT_WAIVED',
      },
      // Older server: omits waivedCause completely.
      {
        id: 'ch-older-server',
        reason: 'CANCELLATION',
        amount: 400,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:55:00.000Z',
        waivedAt: '2026-12-21T10:20:00.000Z',
        waivedByLabel: 'Eleni D.',
        waiveReason: 'Before row 420',
        bill: null,
        putBackRefusal: null,
      },
    ]

    const dto = DeliveryAdminDtoFromJSON({ ...baseJson, charges })
    expect(dto.charges).toHaveLength(6)
    expect(dto.charges?.[0]?.waivedCause).toBe('LEG_ENDED')
    expect(dto.charges?.[1]?.waivedCause).toBe('LEG_ENDED')
    expect(dto.charges?.[2]?.waivedCause).toBe('ADMIN')
    expect(dto.charges?.[3]?.waivedCause).toBe('CORRECTION')
    expect(dto.charges?.[4]?.waivedCause).toBeNull()
    expect(dto.charges?.[5]?.waivedCause).toBeUndefined()
    expect(dto.charges).toEqual(charges)

    // Round-tripping through ToJSON and FromJSON keeps waivedCause on every charge.
    const roundTripped = DeliveryAdminDtoFromJSON(DeliveryAdminDtoToJSON(dto))
    expect(roundTripped.charges).toEqual(charges)
  })
})
