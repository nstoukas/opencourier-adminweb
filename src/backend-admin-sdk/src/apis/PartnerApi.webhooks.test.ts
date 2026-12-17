import { PartnerApi } from './PartnerApi'
import { DeliveriesApi } from './DeliveriesApi'
import { Configuration } from '../runtime'

// Spec 0079, build plan task 7: the hand edited SDK's new routes and fields, against the spec's API table.

function createMockResponse(body: any, status = 200): Response {
  return {
    status,
    headers: {
      get: (header: string) => (header.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: function () {
      return this
    },
  } as unknown as Response
}

const mockFetch = jest.fn()
const config = () =>
  new Configuration({
    fetchApi: mockFetch,
    basePath: 'http://localhost:3000',
    accessToken: () => Promise.resolve('test-admin-token'),
  })

const messageJson = {
  id: 'msg-1',
  deliveryId: 'delivery-1',
  sequence: 2,
  eventType: 'PICKED_UP',
  oldStatus: 'COURIER_ARRIVED_AT_PICKUP_LOCATION',
  newStatus: 'PICKED_UP',
  status: 'GIVEN_UP',
  tries: 5,
  lastAnswer: 'HTTP 502',
  occurredAt: '2026-12-17T10:00:00.000Z',
  deliveredAt: null,
  givenUpAt: '2026-12-17T10:17:35.000Z',
  resentAt: null,
}

const partnerJson = {
  id: 'p-1',
  name: 'Souvlaki Bar',
  phoneNumber: '+302421012345',
  webhookUrl: 'https://souvlaki.example/hook',
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('PartnerApi: messages to a restaurant\'s own system (spec 0079)', () => {
  it('createPartnerWebhookSecret POSTs /partner/:id/webhook-secret and reads the secret and its dates', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(
        { secret: 'whsec_abc', createdAt: '2026-12-17T10:00:00.000Z', previousValidUntil: '2026-12-18T10:00:00.000Z' },
        201
      )
    )
    const answer = await new PartnerApi(config()).createPartnerWebhookSecret({ id: 'p/1 x' })

    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/partner/p%2F1%20x/webhook-secret')
    expect(init.method).toBe('POST')
    expect(init.headers['Authorization']).toBe('Bearer test-admin-token')
    expect(answer).toEqual({
      secret: 'whsec_abc',
      createdAt: new Date('2026-12-17T10:00:00.000Z'),
      previousValidUntil: new Date('2026-12-18T10:00:00.000Z'),
    })
  })

  it('createPartnerWebhookSecret refuses an answer with no secret, so no empty "copy it now" panel opens', async () => {
    mockFetch.mockResolvedValueOnce(createMockResponse({ createdAt: '2026-12-17T10:00:00.000Z' }, 201))
    await expect(new PartnerApi(config()).createPartnerWebhookSecret({ id: 'p-1' })).rejects.toThrow(
      'The server did not send a new secret. Try again.'
    )
  })

  it('getPartnerWebhookMessages GETs /partner/:id/webhook-messages and reads the block', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse({
        lastDeliveredAt: '2026-12-17T09:00:00.000Z',
        waitingCount: 2,
        givenUpCount: 1,
        givenUp: [messageJson],
      })
    )
    const block = await new PartnerApi(config()).getPartnerWebhookMessages({ id: 'p-1' })

    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/partner/p-1/webhook-messages')
    expect(init.method).toBe('GET')
    expect(block.lastDeliveredAt).toEqual(new Date('2026-12-17T09:00:00.000Z'))
    expect(block.waitingCount).toBe(2)
    expect(block.givenUpCount).toBe(1)
    expect(block.givenUp).toHaveLength(1)
    expect(block.givenUp[0]).toMatchObject({
      id: 'msg-1',
      deliveryId: 'delivery-1',
      sequence: 2,
      eventType: 'PICKED_UP',
      status: 'GIVEN_UP',
      tries: 5,
      lastAnswer: 'HTTP 502',
      givenUpAt: new Date('2026-12-17T10:17:35.000Z'),
      deliveredAt: null,
      resentAt: null,
    })
  })

  it('getPartnerWebhookMessages reads a block with nothing delivered', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse({ lastDeliveredAt: null, waitingCount: 0, givenUpCount: 0, givenUp: [] })
    )
    const block = await new PartnerApi(config()).getPartnerWebhookMessages({ id: 'p-1' })
    expect(block).toEqual({ lastDeliveredAt: null, waitingCount: 0, givenUpCount: 0, givenUp: [] })
  })

  it('resendPartnerWebhookMessage POSTs /partner/:id/webhook-messages/:messageId/resend for that message', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse({ ...messageJson, status: 'WAITING', tries: 0, resentAt: '2026-12-17T11:00:00.000Z' })
    )
    const row = await new PartnerApi(config()).resendPartnerWebhookMessage({ id: 'p-1', messageId: 'msg/1' })

    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/partner/p-1/webhook-messages/msg%2F1/resend')
    expect(init.method).toBe('POST')
    expect(row.status).toBe('WAITING')
    expect(row.tries).toBe(0)
    expect(row.resentAt).toEqual(new Date('2026-12-17T11:00:00.000Z'))
  })

  it.each([404, 409])('resendPartnerWebhookMessage rejects on a %i answer', async (status) => {
    mockFetch.mockResolvedValueOnce(createMockResponse({ statusCode: status, code: 'X' }, status))
    await expect(
      new PartnerApi(config()).resendPartnerWebhookMessage({ id: 'p-1', messageId: 'msg-1' })
    ).rejects.toBeDefined()
  })
})

describe('PartnerAdminDto: the signing fields (spec 0079, AC-8, AC-11)', () => {
  it('an edit\'s answer keeps newWebhookSecret, webhookSigning and the two secret dates', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse({
        ...partnerJson,
        webhookSigning: 'SIGNED',
        webhookSecretCreatedAt: '2026-12-17T10:00:00.000Z',
        webhookPreviousSecretUntil: '2026-12-18T10:00:00.000Z',
        newWebhookSecret: 'whsec_made_by_the_edit',
      })
    )
    const saved = await new PartnerApi(config()).updatePartner({
      id: 'p-1',
      partnerUpdateAdminInput: { webhookUrl: 'https://souvlaki.example/hook' },
    })

    expect(saved.newWebhookSecret).toBe('whsec_made_by_the_edit')
    expect(saved.webhookSigning).toBe('SIGNED')
    expect(saved.webhookSecretCreatedAt).toEqual(new Date('2026-12-17T10:00:00.000Z'))
    expect(saved.webhookPreviousSecretUntil).toEqual(new Date('2026-12-18T10:00:00.000Z'))
  })

  it('a restaurant answer without them reads null, and has no newWebhookSecret key at all', async () => {
    mockFetch.mockResolvedValueOnce(createMockResponse({ ...partnerJson, webhookUrl: null }))
    const read = await new PartnerApi(config()).updatePartner({
      id: 'p-1',
      partnerUpdateAdminInput: { webhookUrl: null },
    })

    expect(read.webhookSigning).toBeNull()
    expect(read.webhookSecretCreatedAt).toBeNull()
    expect(read.webhookPreviousSecretUntil).toBeNull()
    expect('newWebhookSecret' in read).toBe(false)
  })
})

describe('DeliveriesApi.getDeliveryWebhookMessages (spec 0079, AC-12)', () => {
  it('GETs /deliveries/:deliveryId/webhook-messages and reads each message, in the server\'s order', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        { ...messageJson, id: 'a', sequence: 1, status: 'DELIVERED', deliveredAt: '2026-12-17T10:00:01.000Z', givenUpAt: null },
        { ...messageJson, id: 'b', sequence: 2 },
      ])
    )
    const list = await new DeliveriesApi(config()).getDeliveryWebhookMessages({ deliveryId: 'del/1' })

    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/deliveries/del%2F1/webhook-messages')
    expect(init.method).toBe('GET')
    expect(init.headers['Authorization']).toBe('Bearer test-admin-token')
    expect(list.map((m) => m.sequence)).toEqual([1, 2])
    expect(list[0]?.deliveredAt).toEqual(new Date('2026-12-17T10:00:01.000Z'))
    expect(list[1]?.givenUpAt).toEqual(new Date('2026-12-17T10:17:35.000Z'))
  })
})
