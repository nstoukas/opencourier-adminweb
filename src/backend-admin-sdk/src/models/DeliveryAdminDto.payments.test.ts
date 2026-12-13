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
