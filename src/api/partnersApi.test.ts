import React from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { act, renderHook, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import {
  partnersApi,
  useDisablePartnerMutation,
  useEnablePartnerMutation,
  useGetPartnerAvailabilityChangesQuery,
  useGetPartnerWaitRecordQuery,
  useCreatePartnerApiKeyMutation,
  useRemovePartnerApiKeyMutation,
  useRotatePartnerPasswordMutation,
} from './partnersApi'
import { useGetDataRequestQuery, useGetDataRequestsQuery } from './dataRequestApi'
import { prepareAdminSdk } from '.'
import { authSlice } from '@/modules/auth/slices/authSlice'
import { ApiError } from '../backend-admin-sdk'
import type {
  PartnerAdminDto,
  PartnerAvailabilityChangeAdminDto,
  PartnerPaginatedAdminDto,
  PartnerWaitRecordAdminDto,
} from '../backend-admin-sdk'

jest.mock('.', () => {
  const actual = jest.requireActual('.')
  return {
    ...actual,
    prepareAdminSdk: jest.fn(),
  }
})

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

// A fresh store per test, so RTK Query's cache never answers a request from an earlier test.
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

const emptyPage: PartnerPaginatedAdminDto = {
  data: [],
  pagination: {
    totalItems: 0,
    perPage: 10,
    totalPages: 0,
    currentItems: 0,
    currentPage: 1,
    prevPage: null,
    nextPage: null,
  },
}

// Row 106: the getPartners endpoint hands the search to the SDK only when there is one.
describe('partnersApi getPartners search (row 106)', () => {
  let mockGetPartners: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetPartners = jest.fn().mockResolvedValue(emptyPage)
    mockPrepareAdminSdk.mockReturnValue({ partners: () => ({ getPartners: mockGetPartners }) })
  })

  it('passes search to sdk.partners().getPartners with page and perPage', async () => {
    const store = setupTestStore()

    const result = await store.dispatch(
      partnersApi.endpoints.getPartners.initiate({ page: 2, perPage: 10, search: 'Νόσης' })
    )

    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
    expect(mockGetPartners).toHaveBeenCalledTimes(1)
    expect(mockGetPartners).toHaveBeenCalledWith({ page: 2, perPage: 10, search: 'Νόσης' })
    expect(result.data).toEqual(emptyPage)
  })

  it.each([
    ['undefined', undefined],
    ['an empty string', ''],
  ])('sends no search key at all when search is %s', async (_label, search) => {
    const store = setupTestStore()

    await store.dispatch(partnersApi.endpoints.getPartners.initiate({ page: 1, perPage: 10, search }))

    expect(mockGetPartners).toHaveBeenCalledTimes(1)
    const sent = mockGetPartners.mock.calls[0][0]
    expect(sent).toEqual({ page: 1, perPage: 10 })
    expect(Object.keys(sent)).not.toContain('search')
  })
})

// Spec 0029 (AC-5, AC-9): partnersApi RTK endpoints for availability.
describe('partnersApi availability endpoints (spec 0029, AC-5 and AC-9)', () => {
  let mockDisablePartner: jest.Mock
  let mockEnablePartner: jest.Mock
  let mockGetPartnerAvailabilityChanges: jest.Mock

  const samplePartner: PartnerAdminDto = {
    id: 'partner-1',
    name: 'Souvlaki Bar',
    phoneNumber: '+302421012345',
    logo: null,
    webhookUrl: null,
    usualPrepMinutes: 15,
    userId: 'u1',
    email: 'souvlaki@bar.gr',
    apiKeyCreatedAt: null,
    pickupAddress: null,
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    updatedAt: new Date('2026-11-01T10:00:00.000Z'),
    availability: {
      busyExtraMinutes: null,
      pausedUntil: null,
      disabledAt: new Date('2026-11-09T10:00:00.000Z'),
      disabledReason: 'Co-op suspension',
      acceptingOrders: false,
      notAcceptingReason: 'The co-op has disabled this restaurant: Co-op suspension',
      notAcceptingCode: null,
      notAcceptingParams: null,
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockDisablePartner = jest.fn().mockResolvedValue(samplePartner)
    mockEnablePartner = jest.fn().mockResolvedValue({
      ...samplePartner,
      availability: {
        ...samplePartner.availability,
        disabledAt: null,
        disabledReason: null,
        acceptingOrders: true,
        notAcceptingReason: null,
      },
    })
    mockGetPartnerAvailabilityChanges = jest.fn().mockResolvedValue([
      {
        id: 'ch-1',
        action: 'DISABLED',
        actorRole: 'ADMIN',
        actorEmail: 'admin@opencourier.org',
        extraMinutes: null,
        pausedUntil: null,
        reason: 'Co-op suspension',
        createdAt: new Date('2026-11-09T10:00:00.000Z'),
      } as PartnerAvailabilityChangeAdminDto,
    ])

    mockPrepareAdminSdk.mockReturnValue({
      partners: () => ({
        disablePartner: mockDisablePartner,
        enablePartner: mockEnablePartner,
        getPartnerAvailabilityChanges: mockGetPartnerAvailabilityChanges,
      }),
    })
  })

  it('exports availability hook functions', () => {
    expect(typeof useDisablePartnerMutation).toBe('function')
    expect(typeof useEnablePartnerMutation).toBe('function')
    expect(typeof useGetPartnerAvailabilityChangesQuery).toBe('function')
  })

  it('disablePartner endpoint calls SDK with id and reason, returns updated partner', async () => {
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.disablePartner.initiate({ id: 'partner-1', reason: 'Co-op suspension' })
    )

    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
    expect(mockDisablePartner).toHaveBeenCalledTimes(1)
    expect(mockDisablePartner).toHaveBeenCalledWith({ id: 'partner-1', reason: 'Co-op suspension' })
    expect(result.data).toEqual(samplePartner)
  })

  it('disablePartner endpoint catches error and returns formatted error object', async () => {
    mockDisablePartner.mockRejectedValue(new Error('Network error'))
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.disablePartner.initiate({ id: 'partner-1', reason: 'Co-op suspension' })
    )

    expect(result.error).toBeDefined()
    expect(result.data).toBeUndefined()
  })

  it('enablePartner endpoint calls SDK with id, returns updated partner', async () => {
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.enablePartner.initiate({ id: 'partner-1' })
    )

    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
    expect(mockEnablePartner).toHaveBeenCalledTimes(1)
    expect(mockEnablePartner).toHaveBeenCalledWith({ id: 'partner-1' })
    expect(result.data.availability?.acceptingOrders).toBe(true)
  })

  // Row 297 (spec 0078, AC-19): a restaurant whose login was erased comes back with a new email.
  it('enablePartner endpoint passes a new login email on to the SDK', async () => {
    const store = setupTestStore()

    await store.dispatch(partnersApi.endpoints.enablePartner.initiate({ id: 'partner-1', email: 'info@taverna.gr' }))

    expect(mockEnablePartner).toHaveBeenCalledTimes(1)
    expect(mockEnablePartner).toHaveBeenCalledWith({ id: 'partner-1', email: 'info@taverna.gr' })
  })

  it('enablePartner endpoint catches error and returns formatted error object', async () => {
    mockEnablePartner.mockRejectedValue(new Error('Not found'))
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.enablePartner.initiate({ id: 'partner-missing' })
    )

    expect(result.error).toBeDefined()
    expect(result.data).toBeUndefined()
  })

  it('getPartnerAvailabilityChanges endpoint calls SDK with id, returns change list', async () => {
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.getPartnerAvailabilityChanges.initiate({ id: 'partner-1' })
    )

    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
    expect(mockGetPartnerAvailabilityChanges).toHaveBeenCalledTimes(1)
    expect(mockGetPartnerAvailabilityChanges).toHaveBeenCalledWith({ id: 'partner-1' })
    expect(result.data).toHaveLength(1)
    expect(result.data[0].action).toBe('DISABLED')
  })

  it('getPartnerAvailabilityChanges endpoint catches error and returns formatted error object', async () => {
    mockGetPartnerAvailabilityChanges.mockRejectedValue(new Error('Unauthorized'))
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.getPartnerAvailabilityChanges.initiate({ id: 'partner-1' })
    )

    expect(result.error).toBeDefined()
    expect(result.data).toBeUndefined()
  })
})

// Spec 0030 (AC-1, AC-6, AC-7): partnersApi RTK endpoint for restaurant wait record.
describe('partnersApi wait record endpoint (spec 0030, AC-1, AC-6, AC-7)', () => {
  let mockGetPartnerWaitRecord: jest.Mock

  const sampleWaitRecord: PartnerWaitRecordAdminDto = {
    days: 30,
    orderCount: 15,
    waitSamples: 12,
    averageWaitMinutes: 5.1,
    lateShare: 0.2,
    prepSamples: 10,
    medianPrepMinutes: 19,
    usualPrepMinutes: 15,
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetPartnerWaitRecord = jest.fn().mockResolvedValue(sampleWaitRecord)

    mockPrepareAdminSdk.mockReturnValue({
      partners: () => ({
        getPartnerWaitRecord: mockGetPartnerWaitRecord,
      }),
    })
  })

  it('exports wait record hook function', () => {
    expect(typeof useGetPartnerWaitRecordQuery).toBe('function')
  })

  it('getPartnerWaitRecord endpoint calls SDK with id and days, returns wait record', async () => {
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.getPartnerWaitRecord.initiate({ id: 'partner-1', days: 30 })
    )

    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
    expect(mockGetPartnerWaitRecord).toHaveBeenCalledTimes(1)
    expect(mockGetPartnerWaitRecord).toHaveBeenCalledWith({ id: 'partner-1', days: 30 })
    expect(result.data).toEqual(sampleWaitRecord)
  })

  it('getPartnerWaitRecord endpoint catches error and returns formatted error object', async () => {
    mockGetPartnerWaitRecord.mockRejectedValue(new Error('Backend error 500'))
    const store = setupTestStore()

    const result: any = await store.dispatch(
      partnersApi.endpoints.getPartnerWaitRecord.initiate({ id: 'partner-1', days: 30 })
    )

    expect(result.error).toBeDefined()
    expect(result.data).toBeUndefined()
  })
})

// Spec 0037 (AC-1, AC-3, AC-4, AC-13): restaurant API key creation, removal, and password rotation.
describe('partnersApi API key and password rotation endpoints (spec 0037)', () => {
  let mockGetPartner: jest.Mock
  let mockCreatePartnerApiKey: jest.Mock
  let mockRemovePartnerApiKey: jest.Mock
  let mockRotatePartnerPassword: jest.Mock

  const samplePartner: PartnerAdminDto = {
    id: 'partner-1',
    name: 'Souvlaki Bar',
    phoneNumber: '+302421012345',
    logo: null,
    webhookUrl: null,
    usualPrepMinutes: 15,
    userId: 'u1',
    email: 'souvlaki@bar.gr',
    apiKeyCreatedAt: new Date('2026-11-18T10:00:00.000Z'),
    pickupAddress: null,
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    updatedAt: new Date('2026-11-01T10:00:00.000Z'),
    availability: undefined,
  }

  const sampleKeyAnswer = {
    apiKey: 'ock_test_generated_api_key_123',
    apiKeyCreatedAt: new Date('2026-11-18T12:00:00.000Z'),
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetPartner = jest.fn().mockResolvedValue(samplePartner)
    mockCreatePartnerApiKey = jest.fn().mockResolvedValue(sampleKeyAnswer)
    mockRemovePartnerApiKey = jest.fn().mockResolvedValue(undefined)
    mockRotatePartnerPassword = jest.fn().mockResolvedValue({ apiKey: 'ock_rotated_key_456' })

    mockPrepareAdminSdk.mockReturnValue({
      partners: () => ({
        getPartner: mockGetPartner,
        createPartnerApiKey: mockCreatePartnerApiKey,
        removePartnerApiKey: mockRemovePartnerApiKey,
        rotatePartnerPassword: mockRotatePartnerPassword,
      }),
    })
  })

  it('exports hook functions for create, remove, and password rotation', () => {
    expect(typeof useCreatePartnerApiKeyMutation).toBe('function')
    expect(typeof useRemovePartnerApiKeyMutation).toBe('function')
    expect(typeof useRotatePartnerPasswordMutation).toBe('function')
  })

  describe('createPartnerApiKey endpoint (AC-3, AC-13)', () => {
    it('calls SDK with partner id and returns key and createdAt', async () => {
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.createPartnerApiKey.initiate({ id: 'partner-1' })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
      expect(mockCreatePartnerApiKey).toHaveBeenCalledTimes(1)
      expect(mockCreatePartnerApiKey).toHaveBeenCalledWith({ id: 'partner-1' })
      expect(result.data).toEqual(sampleKeyAnswer)
    })

    it('catches SDK error and returns formatted error object', async () => {
      mockCreatePartnerApiKey.mockRejectedValue(new Error('Admin role conflict'))
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.createPartnerApiKey.initiate({ id: 'partner-1' })
      )

      expect(result.error).toBeDefined()
      expect(result.data).toBeUndefined()
    })

    it('invalidates Tags.partners so the restaurant card refreshes', async () => {
      const store = setupTestStore()

      // Subscribe to getPartner query
      const sub = store.dispatch(partnersApi.endpoints.getPartner.initiate({ id: 'partner-1' }))
      await sub
      expect(mockGetPartner).toHaveBeenCalledTimes(1)

      // Execute createPartnerApiKey mutation
      await store.dispatch(partnersApi.endpoints.createPartnerApiKey.initiate({ id: 'partner-1' }))

      // Tags.partners invalidation triggers automatic refetch of getPartner
      expect(mockGetPartner).toHaveBeenCalledTimes(2)

      sub.unsubscribe()
    })
  })

  describe('removePartnerApiKey endpoint (AC-4, AC-13)', () => {
    it('calls SDK with partner id and returns data: null on 204', async () => {
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.removePartnerApiKey.initiate({ id: 'partner-1' })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
      expect(mockRemovePartnerApiKey).toHaveBeenCalledTimes(1)
      expect(mockRemovePartnerApiKey).toHaveBeenCalledWith({ id: 'partner-1' })
      expect(result.data).toBeNull()
    })

    it('catches SDK error and returns formatted error object', async () => {
      mockRemovePartnerApiKey.mockRejectedValue(new Error('Partner not found'))
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.removePartnerApiKey.initiate({ id: 'partner-1' })
      )

      expect(result.error).toBeDefined()
      expect(result.data).toBeUndefined()
    })

    it('invalidates Tags.partners so the restaurant card refreshes', async () => {
      const store = setupTestStore()

      const sub = store.dispatch(partnersApi.endpoints.getPartner.initiate({ id: 'partner-1' }))
      await sub
      expect(mockGetPartner).toHaveBeenCalledTimes(1)

      await store.dispatch(partnersApi.endpoints.removePartnerApiKey.initiate({ id: 'partner-1' }))

      expect(mockGetPartner).toHaveBeenCalledTimes(2)

      sub.unsubscribe()
    })
  })

  describe('rotatePartnerPassword endpoint (AC-1, AC-13)', () => {
    it('calls SDK with partner id and password, returning answer with apiKey', async () => {
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.rotatePartnerPassword.initiate({ id: 'partner-1', password: 'newpassword123' })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('admin-token')
      expect(mockRotatePartnerPassword).toHaveBeenCalledTimes(1)
      expect(mockRotatePartnerPassword).toHaveBeenCalledWith({
        id: 'partner-1',
        partnerRotatePasswordAdminInput: { password: 'newpassword123' },
      })
      expect(result.data).toEqual({ apiKey: 'ock_rotated_key_456' })
    })

    it('returns apiKey: null when partner had no API key', async () => {
      mockRotatePartnerPassword.mockResolvedValue({ apiKey: null })
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.rotatePartnerPassword.initiate({ id: 'partner-1', password: 'newpassword123' })
      )

      expect(result.data).toEqual({ apiKey: null })
    })

    it('catches SDK error and returns formatted error object', async () => {
      mockRotatePartnerPassword.mockRejectedValue(new Error('Password rejected'))
      const store = setupTestStore()

      const result: any = await store.dispatch(
        partnersApi.endpoints.rotatePartnerPassword.initiate({ id: 'partner-1', password: 'newpassword123' })
      )

      expect(result.error).toBeDefined()
      expect(result.data).toBeUndefined()
    })

    it('invalidates Tags.partners so the restaurant card refreshes', async () => {
      const store = setupTestStore()

      const sub = store.dispatch(partnersApi.endpoints.getPartner.initiate({ id: 'partner-1' }))
      await sub
      expect(mockGetPartner).toHaveBeenCalledTimes(1)

      await store.dispatch(
        partnersApi.endpoints.rotatePartnerPassword.initiate({ id: 'partner-1', password: 'newpassword123' })
      )

      expect(mockGetPartner).toHaveBeenCalledTimes(2)

      sub.unsubscribe()
    })
  })
})

// Row 296 (spec 0078, AC-19): enabling a restaurant closes any open data request for it as withdrawn, so the data
// requests list and an open request's page must load again after enablePartner succeeds.
describe('partnersApi enablePartner refreshes data requests (row 296, AC-19)', () => {
  let mockEnablePartner: jest.Mock
  let mockListRequests: jest.Mock
  let mockRequestDetails: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockEnablePartner = jest.fn().mockResolvedValue({ id: 'partner-1' })
    mockListRequests = jest.fn().mockResolvedValue({ data: [], total: 0, page: 1, perPage: 20 })
    mockRequestDetails = jest.fn().mockResolvedValue({
      request: { id: 'dr-1', status: 'OPEN' },
      actions: [],
      matches: null,
      blocked: [],
      records: { erased: 0, waiting: 1 },
    })
    mockPrepareAdminSdk.mockReturnValue({
      partners: () => ({ enablePartner: mockEnablePartner }),
      dataRequests: () => ({ list: mockListRequests, details: mockRequestDetails }),
    })
  })

  it('reloads both the data requests list and an open request page after enablePartner succeeds', async () => {
    const store = setupTestStore()
    const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(Provider, { store, children })

    // Subscribe to the data requests list and an open request page, as mounted views do.
    const listSub = renderHook(() => useGetDataRequestsQuery({ status: 'OPEN', page: 1, perPage: 20 }), { wrapper })
    const detailSub = renderHook(() => useGetDataRequestQuery({ id: 'dr-1' }), { wrapper })

    await waitFor(() => {
      expect(mockListRequests).toHaveBeenCalledTimes(1)
      expect(mockRequestDetails).toHaveBeenCalledTimes(1)
    })

    let result: any
    await act(async () => {
      result = await store.dispatch(partnersApi.endpoints.enablePartner.initiate({ id: 'partner-1' }))
    })
    expect(result.error).toBeUndefined()

    await waitFor(() => {
      expect(mockListRequests).toHaveBeenCalledTimes(2)
      expect(mockRequestDetails).toHaveBeenCalledTimes(2)
    })

    listSub.unmount()
    detailSub.unmount()
  })

  it('returns the 409 RESTAURANT_ERASED error when enablePartner is refused (no refetch required)', async () => {
    mockEnablePartner.mockRejectedValue(
      new ApiError(
        'RESTAURANT_ERASED' as any,
        "This restaurant's details were erased, so it can't be enabled or changed. Create a new one.",
        409
      )
    )
    const store = setupTestStore()
    const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(Provider, { store, children })

    const listSub = renderHook(() => useGetDataRequestsQuery({ status: 'OPEN', page: 1, perPage: 20 }), { wrapper })
    const detailSub = renderHook(() => useGetDataRequestQuery({ id: 'dr-1' }), { wrapper })

    await waitFor(() => {
      expect(mockListRequests).toHaveBeenCalledTimes(1)
      expect(mockRequestDetails).toHaveBeenCalledTimes(1)
    })

    let result: any
    await act(async () => {
      result = await store.dispatch(partnersApi.endpoints.enablePartner.initiate({ id: 'partner-1' }))
    })
    expect(result.data).toBeUndefined()
    expect(result.error).toBeInstanceOf(ApiError)
    expect(result.error.statusCode).toBe(409)
    expect(result.error.code).toBe('RESTAURANT_ERASED')

    listSub.unmount()
    detailSub.unmount()
  })
})
