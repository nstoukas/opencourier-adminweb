import {
  type DeliverySubmitEventAdminInput,
  DeliverySubmitEventAdminInputFromJSON,
  DeliverySubmitEventAdminInputToJSON,
} from './DeliverySubmitEventAdminInput'

// Row 253: without `reason` in ToJSON the admin's written reason would never leave the browser.
describe('DeliverySubmitEventAdminInput reason (row 253)', () => {
  it('writes reason in ToJSON beside cancelledBy', () => {
    const input = {
      deliveryId: 'del-253',
      eventType: 'CANCELED',
      cancelledBy: 'COOP',
      reason: 'Restaurant closed early',
    } as DeliverySubmitEventAdminInput
    const json = DeliverySubmitEventAdminInputToJSON(input)
    expect(json.reason).toBe('Restaurant closed early')
    expect(json.cancelledBy).toBe('COOP')
    expect(JSON.parse(JSON.stringify(json))).toHaveProperty('reason', 'Restaurant closed early')
  })

  it('a request with no reason carries no reason key once serialized', () => {
    const json = DeliverySubmitEventAdminInputToJSON({
      deliveryId: 'del-253',
      eventType: 'CANCELED',
    } as DeliverySubmitEventAdminInput)
    expect(JSON.parse(JSON.stringify(json))).not.toHaveProperty('reason')
  })

  it('reads reason in FromJSON, undefined when absent', () => {
    expect(DeliverySubmitEventAdminInputFromJSON({ eventType: 'CANCELED', reason: 'x' }).reason).toBe('x')
    expect(DeliverySubmitEventAdminInputFromJSON({ eventType: 'CANCELED' }).reason).toBeUndefined()
  })
})
