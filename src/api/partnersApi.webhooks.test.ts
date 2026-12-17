import { configureStore } from '@reduxjs/toolkit'
import { partnersApi } from './partnersApi'
import { deliveriesApi } from './deliveriesApi'
import { prepareAdminSdk } from '.'
import { authSlice } from '@/modules/auth/slices/authSlice'

// Spec 0079 (AC-11, AC-12, AC-13): the four RTK endpoints, and what reads again after Send again or a new secret.

jest.mock('.', () => {
  const actual = jest.requireActual('.')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

// partnersApi and deliveriesApi are the same RTK Query api with endpoints added, so one reducer holds both.
function setupTestStore() {
  return configureStore({
    reducer: {
      [partnersApi.reducerPath]: partnersApi.reducer,
      [authSlice.name]: authSlice.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(partnersApi.middleware),
    preloadedState: { auth: { accessToken: 'admin-token' } },
  })
}

const block = { lastDeliveredAt: null, waitingCount: 0, givenUpCount: 0, givenUp: [] }
const row = { id: 'msg-1', deliveryId: 'delivery-1', sequence: 1, status: 'WAITING', tries: 0 }

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

let sdkPartnerMessages: jest.Mock
let sdkDeliveryMessages: jest.Mock
let sdkResend: jest.Mock
let sdkCreateSecret: jest.Mock

beforeEach(() => {
  jest.clearAllMocks()
  sdkPartnerMessages = jest.fn().mockResolvedValue(block)
  sdkDeliveryMessages = jest.fn().mockResolvedValue([row])
  sdkResend = jest.fn().mockResolvedValue(row)
  sdkCreateSecret = jest.fn().mockResolvedValue({ secret: 'whsec_x', createdAt: new Date(), previousValidUntil: null })
  mockPrepareAdminSdk.mockReturnValue({
    partners: () => ({
      getPartnerWebhookMessages: sdkPartnerMessages,
      resendPartnerWebhookMessage: sdkResend,
      createPartnerWebhookSecret: sdkCreateSecret,
    }),
    deliveries: () => ({ getDeliveryWebhookMessages: sdkDeliveryMessages }),
  })
})

describe('the webhook message endpoints (spec 0079)', () => {
  it('Send again calls the resend route, then reads both the restaurant\'s and the order\'s messages again (AC-13)', async () => {
    const store = setupTestStore()
    // Both lists are on screen (subscribed), as when an admin has the restaurant page and an order open.
    const partnerSub = store.dispatch(partnersApi.endpoints.getPartnerWebhookMessages.initiate({ id: 'p-1' }))
    const deliverySub = store.dispatch(
      deliveriesApi.endpoints.getDeliveryWebhookMessages.initiate({ deliveryId: 'delivery-1' })
    )
    await partnerSub
    await deliverySub
    expect(sdkPartnerMessages).toHaveBeenCalledWith({ id: 'p-1' })
    expect(sdkDeliveryMessages).toHaveBeenCalledWith({ deliveryId: 'delivery-1' })
    expect(sdkPartnerMessages).toHaveBeenCalledTimes(1)
    expect(sdkDeliveryMessages).toHaveBeenCalledTimes(1)

    const result = await store.dispatch(
      partnersApi.endpoints.resendPartnerWebhookMessage.initiate({ id: 'p-1', messageId: 'msg-1' })
    )
    expect('data' in result && result.data).toEqual(row)
    expect(sdkResend).toHaveBeenCalledWith({ id: 'p-1', messageId: 'msg-1' })

    await flush()
    await flush()
    expect(sdkPartnerMessages).toHaveBeenCalledTimes(2)
    expect(sdkDeliveryMessages).toHaveBeenCalledTimes(2)

    partnerSub.unsubscribe()
    deliverySub.unsubscribe()
  })

  it('a refused Send again is an error, not data (AC-13)', async () => {
    sdkResend.mockRejectedValue({ statusCode: 409, code: 'WEBHOOK_MESSAGE_NOT_GIVEN_UP', message: 'x' })
    const store = setupTestStore()
    const partnerSub = store.dispatch(partnersApi.endpoints.getPartnerWebhookMessages.initiate({ id: 'p-1' }))
    await partnerSub

    const result = await store.dispatch(
      partnersApi.endpoints.resendPartnerWebhookMessage.initiate({ id: 'p-1', messageId: 'msg-1' })
    )
    expect('error' in result && result.error).toMatchObject({ statusCode: 409, code: 'WEBHOOK_MESSAGE_NOT_GIVEN_UP' })
    expect('data' in result).toBe(false)
    partnerSub.unsubscribe()
  })

  it('a new secret reads the restaurant\'s messages again (they are under the restaurant\'s tag)', async () => {
    const store = setupTestStore()
    const partnerSub = store.dispatch(partnersApi.endpoints.getPartnerWebhookMessages.initiate({ id: 'p-1' }))
    await partnerSub

    await store.dispatch(partnersApi.endpoints.createPartnerWebhookSecret.initiate({ id: 'p-1' }))
    expect(sdkCreateSecret).toHaveBeenCalledWith({ id: 'p-1' })
    await flush()
    await flush()
    expect(sdkPartnerMessages).toHaveBeenCalledTimes(2)
    partnerSub.unsubscribe()
  })
})
