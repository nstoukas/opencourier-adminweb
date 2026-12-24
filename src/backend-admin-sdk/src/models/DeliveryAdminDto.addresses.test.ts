import { DeliveryAdminDtoFromJSON, DeliveryAdminDtoToJSON } from './DeliveryAdminDto'

// Row 364: the hand edited SDK carries the two address lines of the get by id answer.
describe('DeliveryAdminDto pickupAddress and dropoffAddress (row 364)', () => {
  // The smallest delivery JSON the serializers accept: the date fields they convert must be present.
  const baseJson = {
    id: 'del-364',
    status: 'DISPATCHED',
    pickupReadyAt: '2026-12-13T10:00:00.000Z',
    pickupDeadlineAt: '2026-12-13T10:30:00.000Z',
    dropoffReadyAt: '2026-12-13T10:15:00.000Z',
    dropoffEta: null,
    dropoffDeadlineAt: '2026-12-13T10:45:00.000Z',
    createdAt: '2026-12-13T09:55:00.000Z',
  }
  const addresses = { pickupAddress: 'Ermou 120, Volos', dropoffAddress: 'Iasonos 45, Volos' }

  it('reads each line into its own field, and writes both back', () => {
    const dto = DeliveryAdminDtoFromJSON({ ...baseJson, ...addresses })

    expect(dto).toMatchObject(addresses)
    expect(DeliveryAdminDtoToJSON(dto)).toMatchObject(addresses)
  })

  it('keeps null as null', () => {
    const dto = DeliveryAdminDtoFromJSON({ ...baseJson, pickupAddress: null, dropoffAddress: null })

    expect(dto.pickupAddress).toBeNull()
    expect(dto.dropoffAddress).toBeNull()
  })

  it('leaves both undefined when the answer does not carry them', () => {
    const dto = DeliveryAdminDtoFromJSON(baseJson)

    expect(dto.pickupAddress).toBeUndefined()
    expect(dto.dropoffAddress).toBeUndefined()
  })
})
