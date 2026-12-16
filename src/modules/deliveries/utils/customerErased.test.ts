import { createI18n } from '@/i18n/createI18n'
import { DeliveryAdminDtoFromJSON, DeliveryAdminDtoToJSON } from '@/backend-admin-sdk/src/models/DeliveryAdminDto'
import { customerText } from './customerErased'

// Spec 0078 (AC-5): one line that names the customer, or says the details were erased.
describe('customerText (spec 0078, AC-5)', () => {
  const en = createI18n('en').t
  const el = createI18n('el').t
  const customerErasedAt = new Date('2026-12-16T02:40:00.000Z')

  it('says the details were erased, in both languages, where the name is now empty', () => {
    expect(customerText({ dropoffName: '', customerErasedAt }, en)).toBe('Customer details erased')
    expect(customerText({ dropoffName: '', customerErasedAt }, el)).toBe('Τα στοιχεία του πελάτη διαγράφηκαν')
  })

  it('names the customer while they are held, also when an older server sends no customerErasedAt', () => {
    expect(customerText({ dropoffName: 'Giannis S.', customerErasedAt: null }, en)).toBe('Giannis S.')
    expect(customerText({ dropoffName: 'Giannis S.' }, en)).toBe('Giannis S.')
  })

  it('keeps the dash for "no name was given", which is not the same as erased', () => {
    expect(customerText({ dropoffName: '', customerErasedAt: null }, en)).toBe('—')
  })

  it('reads a name of only spaces as no name: the dash, or the erased wording once erased (row 285)', () => {
    expect(customerText({ dropoffName: '   ', customerErasedAt: null }, en)).toBe('—')
    expect(customerText({ dropoffName: '   ', customerErasedAt: null }, el)).toBe('—')
    expect(customerText({ dropoffName: '   ', customerErasedAt }, en)).toBe('Customer details erased')
  })
})

// The hand edited SDK drops a field it does not list, and the pages would then show empty fields with no reason.
describe('DeliveryAdminDto.customerErasedAt (spec 0078, AC-5)', () => {
  const baseJson = {
    id: 'd-erased',
    pickupReadyAt: '2026-05-21T10:00:00.000Z',
    pickupDeadlineAt: '2026-05-21T10:30:00.000Z',
    dropoffReadyAt: '2026-05-21T10:15:00.000Z',
    dropoffEta: null,
    dropoffDeadlineAt: '2026-05-21T10:45:00.000Z',
    createdAt: '2026-05-21T09:55:00.000Z',
  }

  it('reads the time and writes it back', () => {
    const dto = DeliveryAdminDtoFromJSON({ ...baseJson, customerErasedAt: '2026-12-16T02:40:00.000Z' })
    expect(dto.customerErasedAt).toEqual(new Date('2026-12-16T02:40:00.000Z'))
    expect(DeliveryAdminDtoToJSON(dto).customerErasedAt).toBe('2026-12-16T02:40:00.000Z')
  })

  it('null and an older server both read as "held", never as 1970 or an Invalid Date', () => {
    expect(DeliveryAdminDtoFromJSON({ ...baseJson, customerErasedAt: null }).customerErasedAt).toBeNull()
    expect(DeliveryAdminDtoFromJSON(baseJson).customerErasedAt).toBeNull()
  })
})
