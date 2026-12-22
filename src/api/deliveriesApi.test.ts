import { configureStore } from '@reduxjs/toolkit'
import {
  deliveriesApi,
  useGetDeliveryIssuesQuery,
  useGetDeliveriesQuery,
  useSubmitDeliveryEventMutation,
  useGetDeliveryProductReportsQuery,
  useGetProductReportsQuery,
  useCreateDeliveryProductReportMutation,
  useResolveProductReportMutation,
  useMarkDeliveryIssueHandledMutation,
  useAssignDeliveryToCourierMutation,
  useReassignDeliveryMutation,
  useFinishForRiderMutation,
  useRecordFoodOutcomeMutation,
  useWithdrawOfferMutation,
  useLazyGetDeliveryQuery,
} from './deliveriesApi'
import { prepareAdminSdk } from '.'
import { Tags } from './utils/tags'
import { authSlice } from '@/modules/auth/slices/authSlice'
import { ApiError } from '../backend-admin-sdk'
import { BackendAdminSdk } from '../backend-admin-sdk/src/backend-admin-sdk'
import type {
  DeliveryIssueAdminDto,
  DeliveryAdminPaginatedDto,
  DeliveryAdminDto,
  ProductReportAdminDto,
  ProductReportPageAdminDto,
} from '../backend-admin-sdk'
import { EnumDeliveryEventType } from '../shared-types'

jest.mock('.', () => {
  const actual = jest.requireActual('.')
  return {
    ...actual,
    prepareAdminSdk: jest.fn(),
  }
})

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

function setupTestStore(accessToken: string | null = 'test-token') {
  return configureStore({
    reducer: {
      [deliveriesApi.reducerPath]: deliveriesApi.reducer,
      [authSlice.name]: authSlice.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }).concat(deliveriesApi.middleware),
    preloadedState: {
      auth: { accessToken },
    },
  })
}

describe('deliveriesApi endpoints', () => {
  let mockGetDeliveryIssues: jest.Mock
  let mockGetDeliveryEvents: jest.Mock
  let mockGetDeliveries: jest.Mock
  let mockSubmitOrderEvent: jest.Mock
  let mockGetDeliveryProductReports: jest.Mock
  let mockGetProductReports: jest.Mock
  let mockCreateDeliveryProductReport: jest.Mock
  let mockResolveProductReport: jest.Mock
  let mockMarkDeliveryIssueHandled: jest.Mock
  let mockReassignDelivery: jest.Mock
  let mockFinishForRider: jest.Mock
  let mockRecordFoodOutcome: jest.Mock
  let mockWithdrawOffer: jest.Mock
  let mockGetDelivery: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetDeliveryIssues = jest.fn()
    mockGetDeliveryEvents = jest.fn()
    mockGetDeliveries = jest.fn()
    mockGetDelivery = jest.fn()
    mockSubmitOrderEvent = jest.fn()
    mockGetDeliveryProductReports = jest.fn()
    mockGetProductReports = jest.fn()
    mockCreateDeliveryProductReport = jest.fn()
    mockResolveProductReport = jest.fn()
    mockMarkDeliveryIssueHandled = jest.fn()
    mockReassignDelivery = jest.fn()
    mockFinishForRider = jest.fn()
    mockRecordFoodOutcome = jest.fn()
    mockWithdrawOffer = jest.fn()
    mockPrepareAdminSdk.mockReturnValue({
      deliveries: () => ({
        getDeliveryIssues: mockGetDeliveryIssues,
        getDeliveryEvents: mockGetDeliveryEvents,
        getDeliveries: mockGetDeliveries,
        getDelivery: mockGetDelivery,
        submitOrderEvent: mockSubmitOrderEvent,
        getDeliveryProductReports: mockGetDeliveryProductReports,
        getProductReports: mockGetProductReports,
        createDeliveryProductReport: mockCreateDeliveryProductReport,
        resolveProductReport: mockResolveProductReport,
        markDeliveryIssueHandled: mockMarkDeliveryIssueHandled,
        reassignDelivery: mockReassignDelivery,
        finishForRider: mockFinishForRider,
        recordFoodOutcome: mockRecordFoodOutcome,
        withdrawOffer: mockWithdrawOffer,
      }),
    })
  })

  it('exports useGetDeliveryIssuesQuery hook function', () => {
    expect(typeof useGetDeliveryIssuesQuery).toBe('function')
  })

  it('defines getDeliveryIssues endpoint on deliveriesApi', () => {
    expect(deliveriesApi.endpoints.getDeliveryIssues).toBeDefined()
    expect(typeof deliveriesApi.endpoints.getDeliveryIssues.initiate).toBe('function')
  })

  it('declares deliveryIssues tag type in Tags and associates with endpoint', () => {
    expect(Tags.deliveryIssues).toBe('DeliveryIssues')
    expect(Tags.tagTypes).toContain('DeliveryIssues')
  })

  it('calls sdk.deliveries().getDeliveryIssues with deliveryId and resolves data', async () => {
    const store = setupTestStore('valid-admin-token')
    const mockIssues: DeliveryIssueAdminDto[] = [
      {
        id: 'issue-1',
        courierId: 'courier-1',
        courierName: 'Courier One',
        reason: 'WRONG_ADDRESS',
        note: 'Apartment 4B',
        createdAt: new Date('2026-10-27T10:00:00Z'),
        handledAt: null,
        handledBy: null,
      },
    ]

    mockGetDeliveryIssues.mockResolvedValueOnce(mockIssues)

    const result = await store.dispatch(
      deliveriesApi.endpoints.getDeliveryIssues.initiate({ deliveryId: 'del-100' })
    )

    // Token forwarded to prepareAdminSdk
    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')

    // SDK called with exactly deliveryId
    expect(mockGetDeliveryIssues).toHaveBeenCalledTimes(1)
    expect(mockGetDeliveryIssues).toHaveBeenCalledWith({ deliveryId: 'del-100' })

    // getDeliveryEvents is NOT called
    expect(mockGetDeliveryEvents).not.toHaveBeenCalled()

    // Query result resolves the SDK data and has no error
    expect(result.data).toEqual(mockIssues)
    expect(result.error).toBeUndefined()
  })

  it('handles SDK rejection (e.g. 404 ApiError): sets error and leaves data undefined, never []', async () => {
    const store = setupTestStore('valid-admin-token')
    const apiError = new ApiError('DELIVERY_NOT_FOUND' as any, 'Delivery not found', 404)
    mockGetDeliveryIssues.mockRejectedValueOnce(apiError)

    const result = await store.dispatch(
      deliveriesApi.endpoints.getDeliveryIssues.initiate({ deliveryId: 'non-existent-del' })
    )

    expect(mockGetDeliveryIssues).toHaveBeenCalledWith({ deliveryId: 'non-existent-del' })

    // Error is set on the result
    expect(result.error).toBeDefined()
    expect(result.error).toEqual(apiError)

    // Data is undefined, never an empty array []
    expect(result.data).toBeUndefined()
    expect(result.data).not.toEqual([])
  })

  describe('getDeliveries endpoint (row 96: forwards state and search)', () => {
    it('exports useGetDeliveriesQuery hook function', () => {
      expect(typeof useGetDeliveriesQuery).toBe('function')
    })

    it('defines getDeliveries endpoint on deliveriesApi with deliveries tag', () => {
      expect(deliveriesApi.endpoints.getDeliveries).toBeDefined()
      expect(typeof deliveriesApi.endpoints.getDeliveries.initiate).toBe('function')
      expect(Tags.deliveries).toBe('Deliveries')
    })

    it('forwards state, search, page and perPage parameters to sdk.deliveries().getDeliveries', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockResult: DeliveryAdminPaginatedDto = {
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
      mockGetDeliveries.mockResolvedValueOnce(mockResult)

      const queryParams = {
        state: 'active' as const,
        search: 'Nikou',
        page: 1,
        perPage: 10,
      }

      const result = await store.dispatch(
        deliveriesApi.endpoints.getDeliveries.initiate(queryParams)
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockGetDeliveries).toHaveBeenCalledWith(queryParams)
      expect(result.data).toEqual(mockResult)
    })
  })

  describe('submitDeliveryEvent endpoint (spec 0015, AC-5)', () => {
    it('exports useSubmitDeliveryEventMutation hook function', () => {
      expect(typeof useSubmitDeliveryEventMutation).toBe('function')
    })

    it('passes cancelledBy to sdk.deliveries().submitOrderEvent when cancelling as COOP, RESTAURANT, or CUSTOMER', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery= {
        id: 'del-101',
        status: 'CANCELED',
        currencyCode: 'EUR',
      } as DeliveryAdminDto
      mockSubmitOrderEvent.mockResolvedValueOnce(mockDelivery)

      const result = await store.dispatch(
        deliveriesApi.endpoints.submitDeliveryEvent.initiate({
          deliveryId: 'del-101',
          eventType: EnumDeliveryEventType.CANCELED,
          cancelledBy: 'COOP',
        })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockSubmitOrderEvent).toHaveBeenCalledWith({
        id: 'del-101',
        deliverySubmitEventAdminInput: {
          deliveryId: 'del-101',
          eventType: 'CANCELED',
          cancelledBy: 'COOP',
        },
      })
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)

      // Test with RESTAURANT
      mockSubmitOrderEvent.mockResolvedValueOnce(mockDelivery)
      await store.dispatch(
        deliveriesApi.endpoints.submitDeliveryEvent.initiate({
          deliveryId: 'del-101',
          eventType: EnumDeliveryEventType.CANCELED,
          cancelledBy: 'RESTAURANT',
        })
      )
      expect(mockSubmitOrderEvent).toHaveBeenLastCalledWith({
        id: 'del-101',
        deliverySubmitEventAdminInput: {
          deliveryId: 'del-101',
          eventType: 'CANCELED',
          cancelledBy: 'RESTAURANT',
        },
      })
    })

    it('does not include cancelledBy when not provided', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery= {
        id: 'del-102',
        status: 'DISPATCHED',
        currencyCode: 'EUR',
      } as DeliveryAdminDto
      mockSubmitOrderEvent.mockResolvedValueOnce(mockDelivery)

      await store.dispatch(
        deliveriesApi.endpoints.submitDeliveryEvent.initiate({
          deliveryId: 'del-102',
          eventType: EnumDeliveryEventType.ARRIVED_AT_PICKUP_LOCATION,
        })
      )

      expect(mockSubmitOrderEvent).toHaveBeenCalledWith({
        id: 'del-102',
        deliverySubmitEventAdminInput: {
          deliveryId: 'del-102',
          eventType: 'ARRIVED_AT_PICKUP_LOCATION',
        },
      })
      const payload = mockSubmitOrderEvent.mock.calls[0][0].deliverySubmitEventAdminInput
      expect(payload).not.toHaveProperty('cancelledBy')
    })
  })

  describe('getDeliveryProductReports endpoint (spec 0032, AC-6)', () => {
    it('exports useGetDeliveryProductReportsQuery hook function', () => {
      expect(typeof useGetDeliveryProductReportsQuery).toBe('function')
    })

    it('defines getDeliveryProductReports endpoint on deliveriesApi with productReports tag', () => {
      expect(deliveriesApi.endpoints.getDeliveryProductReports).toBeDefined()
      expect(typeof deliveriesApi.endpoints.getDeliveryProductReports.initiate).toBe('function')
      expect(Tags.productReports).toBe('ProductReports')
    })

    it('calls sdk.deliveries().getDeliveryProductReports with deliveryId and resolves data', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockReports: ProductReportAdminDto[] = [
        {
          id: 'report-1',
          deliveryId: 'del-100',
          kind: 'WRONG_ITEM',
          source: 'COURIER',
          reporterEmail: 'rider@example.com',
          itemName: 'Pizza Margherita',
          note: null,
          resolvedAt: null,
          resolution: null,
          createdAt: new Date('2026-11-09T08:00:00Z'),
        },
      ]

      mockGetDeliveryProductReports.mockResolvedValueOnce(mockReports)

      const result = await store.dispatch(
        deliveriesApi.endpoints.getDeliveryProductReports.initiate({ deliveryId: 'del-100' })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockGetDeliveryProductReports).toHaveBeenCalledTimes(1)
      expect(mockGetDeliveryProductReports).toHaveBeenCalledWith({ deliveryId: 'del-100' })
      expect(result.data).toEqual(mockReports)
      expect(result.error).toBeUndefined()
    })

    it('handles SDK rejection (e.g. 404 ApiError): sets error and leaves data undefined', async () => {
      const store = setupTestStore('valid-admin-token')
      const apiError = new ApiError('DELIVERY_NOT_FOUND' as any, 'Delivery not found', 404)
      mockGetDeliveryProductReports.mockRejectedValueOnce(apiError)

      const result = await store.dispatch(
        deliveriesApi.endpoints.getDeliveryProductReports.initiate({ deliveryId: 'non-existent' })
      )

      expect(mockGetDeliveryProductReports).toHaveBeenCalledWith({ deliveryId: 'non-existent' })
      expect(result.error).toEqual(apiError)
      expect(result.data).toBeUndefined()
    })
  })

  describe('getProductReports endpoint (spec 0032, AC-6)', () => {
    it('exports useGetProductReportsQuery hook function', () => {
      expect(typeof useGetProductReportsQuery).toBe('function')
    })

    it('defines getProductReports endpoint on deliveriesApi with productReports tag', () => {
      expect(deliveriesApi.endpoints.getProductReports).toBeDefined()
      expect(typeof deliveriesApi.endpoints.getProductReports.initiate).toBe('function')
    })

    it('forwards state, page and perPage parameters to sdk.deliveries().getProductReports', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockResult: ProductReportPageAdminDto = {
        data: [],
        pagination: { total: 0, page: 1, perPage: 20 },
      }
      mockGetProductReports.mockResolvedValueOnce(mockResult)

      const params = { state: 'open' as const, page: 1, perPage: 20 }
      const result = await store.dispatch(
        deliveriesApi.endpoints.getProductReports.initiate(params)
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockGetProductReports).toHaveBeenCalledWith(params)
      expect(result.data).toEqual(mockResult)
    })
  })

  describe('createDeliveryProductReport endpoint (spec 0032, AC-1, AC-9)', () => {
    it('exports useCreateDeliveryProductReportMutation hook function', () => {
      expect(typeof useCreateDeliveryProductReportMutation).toBe('function')
    })

    it('defines createDeliveryProductReport endpoint on deliveriesApi', () => {
      expect(deliveriesApi.endpoints.createDeliveryProductReport).toBeDefined()
      expect(typeof deliveriesApi.endpoints.createDeliveryProductReport.initiate).toBe('function')
    })

    it('forwards payload to sdk.deliveries().createDeliveryProductReport and returns created report', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockCreatedReport: ProductReportAdminDto = {
        id: 'report-new',
        deliveryId: 'del-200',
        kind: 'MISSING_ITEM',
        source: 'ADMIN',
        reporterEmail: 'admin@coop.gr',
        itemName: 'Fries',
        note: 'Customer phoned',
        resolvedAt: null,
        resolution: null,
        createdAt: new Date('2026-11-09T09:00:00Z'),
      }

      mockCreateDeliveryProductReport.mockResolvedValueOnce(mockCreatedReport)

      const payload = {
        deliveryId: 'del-200',
        kind: 'MISSING_ITEM' as const,
        itemName: 'Fries',
        note: 'Customer phoned',
      }

      const result = await store.dispatch(
        deliveriesApi.endpoints.createDeliveryProductReport.initiate(payload)
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockCreateDeliveryProductReport).toHaveBeenCalledWith(payload)
      expect('data' in result ? result.data : undefined).toEqual(mockCreatedReport)
    })
  })

  describe('resolveProductReport endpoint (spec 0032, AC-7)', () => {
    it('exports useResolveProductReportMutation hook function', () => {
      expect(typeof useResolveProductReportMutation).toBe('function')
    })

    it('defines resolveProductReport endpoint on deliveriesApi', () => {
      expect(deliveriesApi.endpoints.resolveProductReport).toBeDefined()
      expect(typeof deliveriesApi.endpoints.resolveProductReport.initiate).toBe('function')
    })

    it('forwards id and resolution to sdk.deliveries().resolveProductReport', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockResolvedReport: ProductReportAdminDto = {
        id: 'report-300',
        deliveryId: 'del-300',
        kind: 'WRONG_ITEM',
        source: 'COURIER',
        reporterEmail: 'rider@example.com',
        itemName: 'Burger',
        note: null,
        resolvedAt: new Date('2026-11-09T10:00:00Z'),
        resolution: 'Voucher issued',
        createdAt: new Date('2026-11-09T09:30:00Z'),
      }

      mockResolveProductReport.mockResolvedValueOnce(mockResolvedReport)

      const payload = { id: 'report-300', resolution: 'Voucher issued' }
      const result = await store.dispatch(
        deliveriesApi.endpoints.resolveProductReport.initiate(payload)
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockResolveProductReport).toHaveBeenCalledWith(payload)
      expect('data' in result ? result.data : undefined).toEqual(mockResolvedReport)
    })
  })

  describe('markDeliveryIssueHandled endpoint (spec 0034, AC-7)', () => {
    it('exports useMarkDeliveryIssueHandledMutation hook function', () => {
      expect(typeof useMarkDeliveryIssueHandledMutation).toBe('function')
    })

    it('defines markDeliveryIssueHandled endpoint on deliveriesApi', () => {
      expect(deliveriesApi.endpoints.markDeliveryIssueHandled).toBeDefined()
      expect(typeof deliveriesApi.endpoints.markDeliveryIssueHandled.initiate).toBe('function')
    })

    it('calls sdk.deliveries().markDeliveryIssueHandled with deliveryId and issueId, returning handled report', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockHandledIssue: DeliveryIssueAdminDto = {
        id: 'issue-55',
        courierId: 'c-1',
        courierName: 'Courier One',
        reason: 'WRONG_ADDRESS',
        note: null,
        createdAt: new Date('2026-11-09T10:00:00Z'),
        handledAt: new Date('2026-11-09T10:15:00Z'),
        handledBy: { id: 'user-99', username: 'alex', email: 'alex@example.com' },
      }

      mockMarkDeliveryIssueHandled.mockResolvedValueOnce(mockHandledIssue)

      const payload = { deliveryId: 'del-55', issueId: 'issue-55' }
      const result = await store.dispatch(
        deliveriesApi.endpoints.markDeliveryIssueHandled.initiate(payload)
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockMarkDeliveryIssueHandled).toHaveBeenCalledWith(payload)
      expect('data' in result ? result.data : undefined).toEqual(mockHandledIssue)
    })

    it('invalidates Tags.deliveryIssues on success so subscribed queries refetch', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockIssues: DeliveryIssueAdminDto[] = [
        {
          id: 'issue-55',
          courierId: 'c-1',
          courierName: 'Courier One',
          reason: 'WRONG_ADDRESS',
          note: null,
          createdAt: new Date('2026-11-09T10:00:00Z'),
          handledAt: null,
          handledBy: null,
        },
      ]
      mockGetDeliveryIssues.mockResolvedValue(mockIssues)
      mockMarkDeliveryIssueHandled.mockResolvedValueOnce({
        ...mockIssues[0],
        handledAt: new Date('2026-11-09T10:15:00Z'),
      })

      // Query providing Tags.deliveryIssues is subscribed
      const sub = store.dispatch(
        deliveriesApi.endpoints.getDeliveryIssues.initiate({ deliveryId: 'del-55' }, { subscribe: true })
      )
      await sub
      expect(mockGetDeliveryIssues).toHaveBeenCalledTimes(1)

      // Mutation that invalidates Tags.deliveryIssues is dispatched
      await store.dispatch(
        deliveriesApi.endpoints.markDeliveryIssueHandled.initiate({
          deliveryId: 'del-55',
          issueId: 'issue-55',
        })
      )

      // Invalidation triggers automatic refetch of the subscribed query
      expect(mockGetDeliveryIssues).toHaveBeenCalledTimes(2)

      sub.unsubscribe()
    })
  })

  describe('assignDeliveryToCourier endpoint (spec 0043, AC-6, AC-8)', () => {
    it('exports useAssignDeliveryToCourierMutation hook function', () => {
      expect(typeof useAssignDeliveryToCourierMutation).toBe('function')
    })

    it('defines assignDeliveryToCourier endpoint on deliveriesApi', () => {
      expect(deliveriesApi.endpoints.assignDeliveryToCourier).toBeDefined()
      expect(typeof deliveriesApi.endpoints.assignDeliveryToCourier.initiate).toBe('function')
    })

    it('calls submitOrderEvent with deliverySubmitEventAdminInput.confirmOverCapacity true when given true', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-201',
        status: 'ACCEPTED',
        currencyCode: 'EUR',
      } as any

      mockSubmitOrderEvent.mockResolvedValueOnce(mockDelivery)

      const result = await store.dispatch(
        deliveriesApi.endpoints.assignDeliveryToCourier.initiate({
          deliveryId: 'del-201',
          courierId: 'c-101',
          confirmOverCapacity: true,
        })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockSubmitOrderEvent).toHaveBeenCalledWith({
        id: 'del-201',
        deliverySubmitEventAdminInput: {
          deliveryId: 'del-201',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'c-101',
          confirmOverCapacity: true,
        },
      })
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)
    })

    it('calls submitOrderEvent with deliverySubmitEventAdminInput.confirmOverCapacity false or absent when not given', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-202',
        status: 'ACCEPTED',
        currencyCode: 'EUR',
      } as any

      // Explicitly false
      mockSubmitOrderEvent.mockResolvedValueOnce(mockDelivery)
      await store.dispatch(
        deliveriesApi.endpoints.assignDeliveryToCourier.initiate({
          deliveryId: 'del-202',
          courierId: 'c-102',
          confirmOverCapacity: false,
        })
      )

      expect(mockSubmitOrderEvent).toHaveBeenLastCalledWith({
        id: 'del-202',
        deliverySubmitEventAdminInput: {
          deliveryId: 'del-202',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'c-102',
          confirmOverCapacity: false,
        },
      })

      // Omitted / absent
      mockSubmitOrderEvent.mockResolvedValueOnce(mockDelivery)
      await store.dispatch(
        deliveriesApi.endpoints.assignDeliveryToCourier.initiate({
          deliveryId: 'del-202',
          courierId: 'c-102',
        })
      )

      expect(mockSubmitOrderEvent).toHaveBeenLastCalledWith({
        id: 'del-202',
        deliverySubmitEventAdminInput: {
          deliveryId: 'del-202',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'c-102',
          confirmOverCapacity: undefined,
        },
      })
    })

    it('handles SDK rejection (e.g. 409 BOX_OVER_CAPACITY): sets error and leaves data undefined', async () => {
      const store = setupTestStore('valid-admin-token')
      const apiError = new ApiError('BOX_OVER_CAPACITY' as any, 'Assignment would exceed courier box capacity', 409)
      mockSubmitOrderEvent.mockRejectedValueOnce(apiError)

      const result: any = await store.dispatch(
        deliveriesApi.endpoints.assignDeliveryToCourier.initiate({
          deliveryId: 'del-203',
          courierId: 'c-103',
          confirmOverCapacity: false,
        })
      )

      expect(result.error).toBeDefined()
      expect(result.error).toEqual(apiError)
      expect(result.data).toBeUndefined()
    })
  })

  describe('reassignDelivery endpoint (spec 0043, AC-6, AC-8)', () => {
    it('exports useReassignDeliveryMutation hook function', () => {
      expect(typeof useReassignDeliveryMutation).toBe('function')
    })

    it('defines reassignDelivery endpoint on deliveriesApi', () => {
      expect(deliveriesApi.endpoints.reassignDelivery).toBeDefined()
      expect(typeof deliveriesApi.endpoints.reassignDelivery.initiate).toBe('function')
    })

    it('calls reassignDelivery with deliveryReassignAdminInput.confirmOverCapacity true when given true', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-301',
        status: 'ACCEPTED',
        currencyCode: 'EUR',
      } as any

      mockReassignDelivery.mockResolvedValueOnce(mockDelivery)

      const payload = {
        deliveryId: 'del-301',
        courierId: 'c-201',
        payoutPolicy: 'HALF',
        message: 'Reassigned due to full box override',
        confirmOverCapacity: true,
      }

      const result = await store.dispatch(
        deliveriesApi.endpoints.reassignDelivery.initiate(payload)
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockReassignDelivery).toHaveBeenCalledWith({
        id: 'del-301',
        deliveryReassignAdminInput: {
          courierId: 'c-201',
          payoutPolicy: 'HALF',
          message: 'Reassigned due to full box override',
          confirmOverCapacity: true,
        },
      })
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)
    })

    it('calls reassignDelivery with deliveryReassignAdminInput.confirmOverCapacity false or absent when not given', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-302',
        status: 'ACCEPTED',
        currencyCode: 'EUR',
      } as any

      // Explicitly false
      mockReassignDelivery.mockResolvedValueOnce(mockDelivery)
      await store.dispatch(
        deliveriesApi.endpoints.reassignDelivery.initiate({
          deliveryId: 'del-302',
          courierId: 'c-202',
          confirmOverCapacity: false,
        })
      )

      expect(mockReassignDelivery).toHaveBeenLastCalledWith({
        id: 'del-302',
        deliveryReassignAdminInput: {
          courierId: 'c-202',
          payoutPolicy: undefined,
          message: undefined,
          confirmOverCapacity: false,
        },
      })

      // Omitted / absent
      mockReassignDelivery.mockResolvedValueOnce(mockDelivery)
      await store.dispatch(
        deliveriesApi.endpoints.reassignDelivery.initiate({
          deliveryId: 'del-302',
          courierId: 'c-202',
        })
      )

      expect(mockReassignDelivery).toHaveBeenLastCalledWith({
        id: 'del-302',
        deliveryReassignAdminInput: {
          courierId: 'c-202',
          payoutPolicy: undefined,
          message: undefined,
          confirmOverCapacity: undefined,
        },
      })
    })

    it('handles SDK rejection (e.g. 409 BOX_OVER_CAPACITY): sets error and leaves data undefined', async () => {
      const store = setupTestStore('valid-admin-token')
      const apiError = new ApiError('BOX_OVER_CAPACITY' as any, 'Reassignment would exceed courier box capacity', 409)
      mockReassignDelivery.mockRejectedValueOnce(apiError)

      const result: any = await store.dispatch(
        deliveriesApi.endpoints.reassignDelivery.initiate({
          deliveryId: 'del-303',
          courierId: 'c-203',
          confirmOverCapacity: false,
        })
      )

      expect(result.error).toBeDefined()
      expect(result.error).toEqual(apiError)
      expect(result.data).toBeUndefined()
    })
  })

  describe('finishForRider endpoint (spec 0055, AC-7, AC-9)', () => {
    it('exports useFinishForRiderMutation hook function', () => {
      expect(typeof useFinishForRiderMutation).toBe('function')
    })

    it('calls sdk.deliveries().finishForRider with reason, deliveredAt, and setRiderOffline', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-55-1',
        status: 'DROPPED_OFF',
        currencyCode: 'EUR',
      } as any
      mockFinishForRider.mockResolvedValueOnce(mockDelivery)

      const result = await store.dispatch(
        deliveriesApi.endpoints.finishForRider.initiate({
          deliveryId: 'del-55-1',
          reason: 'Rider phone died',
          deliveredAt: '2026-12-01T10:15:00.000Z',
          setRiderOffline: true,
        })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockFinishForRider).toHaveBeenCalledWith({
        id: 'del-55-1',
        deliveryFinishForRiderAdminInput: {
          reason: 'Rider phone died',
          deliveredAt: '2026-12-01T10:15:00.000Z',
          setRiderOffline: true,
        },
      })
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)
    })

    it('preserves ApiError with riderSetOffline on 409 rejection', async () => {
      const store = setupTestStore('valid-admin-token')
      const apiError = new ApiError(
        'FINISH_ALREADY_MOVED' as any,
        'This delivery has already moved on.',
        409,
        undefined,
        undefined,
        undefined,
        true
      )
      mockFinishForRider.mockRejectedValueOnce(apiError)

      const result: any = await store.dispatch(
        deliveriesApi.endpoints.finishForRider.initiate({
          deliveryId: 'del-55-2',
          reason: 'Phone died',
          deliveredAt: '2026-12-01T10:15:00.000Z',
          setRiderOffline: true,
        })
      )

      expect(result.error).toBe(apiError)
      expect(result.error.riderSetOffline).toBe(true)
      expect(result.data).toBeUndefined()
    })

    it('invalidates deliveries, deliveryEvents, and couriers tags so rider status refreshes too', async () => {
      // Import couriersApi so getCourier is registered on the shared baseApi slice
      const { couriersApi } = require('./couriersApi')
      const dispatchedActions: any[] = []
      const store = configureStore({
        reducer: {
          [deliveriesApi.reducerPath]: deliveriesApi.reducer,
          [authSlice.name]: authSlice.reducer,
        },
        middleware: (getDefaultMiddleware) =>
          getDefaultMiddleware({ serializableCheck: false, immutableCheck: false })
            .concat(deliveriesApi.middleware)
            .concat(() => (next) => (action) => {
              dispatchedActions.push(action)
              return next(action)
            }),
        preloadedState: { auth: { accessToken: 'valid-admin-token' } },
      })

      mockGetDeliveries.mockResolvedValue({ data: [], pagination: { total: 0, page: 1, perPage: 10 } })
      mockGetDeliveryEvents.mockResolvedValue([])
      mockFinishForRider.mockResolvedValueOnce({ id: 'del-55-3', status: 'DROPPED_OFF' })
      mockPrepareAdminSdk.mockReturnValue({
        deliveries: () => ({
          getDeliveries: mockGetDeliveries,
          getDeliveryEvents: mockGetDeliveryEvents,
          finishForRider: mockFinishForRider,
        }),
        couriers: () => ({
          getCourierById: jest.fn().mockResolvedValue({ id: 'c-1', status: 'ONLINE' }),
        }),
      })

      await store.dispatch(deliveriesApi.endpoints.getDeliveries.initiate({}))
      await store.dispatch(deliveriesApi.endpoints.getDeliveryEvents.initiate({ deliveryId: 'del-55-3' }))
      await store.dispatch(couriersApi.endpoints.getCourier.initiate({ id: 'c-1' }))
      dispatchedActions.length = 0

      await store.dispatch(
        deliveriesApi.endpoints.finishForRider.initiate({
          deliveryId: 'del-55-3',
          reason: 'Phone died',
          deliveredAt: '2026-12-01T10:15:00.000Z',
          setRiderOffline: true,
        })
      )

      const refetchedEndpoints = dispatchedActions
        .filter((a) => a.type === 'api/executeQuery/pending')
        .map((a) => a.meta?.arg?.endpointName)

      expect(refetchedEndpoints).toContain('getDeliveries')
      expect(refetchedEndpoints).toContain('getDeliveryEvents')
      expect(refetchedEndpoints).toContain('getCourier')
    })
  })

  describe('withdrawOffer endpoint (spec 0058, AC-9)', () => {
    it('exports useWithdrawOfferMutation hook function', () => {
      expect(typeof useWithdrawOfferMutation).toBe('function')
    })

    it('calls sdk.deliveries().withdrawOffer with courierId, offeredAt, and reason when given', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-58-1',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
      } as any
      mockWithdrawOffer.mockResolvedValueOnce(mockDelivery)

      const result = await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-58-1',
          courierId: 'c-1',
          offeredAt: '2026-12-01T10:05:00.000Z',
          reason: 'Dead phone',
        })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockWithdrawOffer).toHaveBeenCalledWith({
        id: 'del-58-1',
        deliveryWithdrawOfferAdminInput: {
          courierId: 'c-1',
          offeredAt: '2026-12-01T10:05:00.000Z',
          reason: 'Dead phone',
        },
      })
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)
    })

    it('keeps offeredAt null and omits reason when reason is not provided', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-58-2',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
      } as any
      mockWithdrawOffer.mockResolvedValueOnce(mockDelivery)

      await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-58-2',
          courierId: 'c-2',
          offeredAt: null,
        })
      )

      expect(mockWithdrawOffer).toHaveBeenCalledWith({
        id: 'del-58-2',
        deliveryWithdrawOfferAdminInput: {
          courierId: 'c-2',
          offeredAt: null,
        },
      })
      const sentInput = mockWithdrawOffer.mock.calls[0][0].deliveryWithdrawOfferAdminInput
      expect('reason' in sentInput).toBe(false)
    })

    it('preserves 409 OFFER_NOT_OPEN ApiError on rejection', async () => {
      const store = setupTestStore('valid-admin-token')
      const apiError = new ApiError(
        'OFFER_NOT_OPEN' as any,
        'This offer has already ended or changed.',
        409
      )
      mockWithdrawOffer.mockRejectedValueOnce(apiError)

      const result: any = await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-58-3',
          courierId: 'c-3',
          offeredAt: '2026-12-01T10:05:00.000Z',
        })
      )

      expect(result.error).toBe(apiError)
      expect(result.error.code).toBe('OFFER_NOT_OPEN')
      expect(result.data).toBeUndefined()
    })

    it('invalidates deliveries and deliveryEvents tags on both success and 409 refusal (AC-9)', async () => {
      const store = setupTestStore('valid-admin-token')
      mockGetDelivery.mockResolvedValue({ id: 'del-58-4', status: 'ASSIGNING_COURIER' })
      mockGetDeliveryEvents.mockResolvedValue([])

      // Subscribe both the delivery query and its events timeline
      const subDelivery = store.dispatch(
        deliveriesApi.endpoints.getDelivery.initiate({ id: 'del-58-4' }, { subscribe: true })
      )
      const subEvents = store.dispatch(
        deliveriesApi.endpoints.getDeliveryEvents.initiate({ deliveryId: 'del-58-4' }, { subscribe: true })
      )
      await Promise.all([subDelivery, subEvents])
      expect(mockGetDelivery).toHaveBeenCalledTimes(1)
      expect(mockGetDeliveryEvents).toHaveBeenCalledTimes(1)

      // 1. Success reloads both delivery and timeline
      mockWithdrawOffer.mockResolvedValueOnce({ id: 'del-58-4', status: 'ASSIGNING_COURIER' })
      await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-58-4',
          courierId: 'c-4',
          offeredAt: '2026-12-01T10:05:00.000Z',
        })
      )
      expect(mockGetDelivery).toHaveBeenCalledTimes(2)
      expect(mockGetDeliveryEvents).toHaveBeenCalledTimes(2)

      // 2. 409 OFFER_NOT_OPEN refusal also reloads both delivery and timeline
      mockWithdrawOffer.mockRejectedValueOnce(
        new ApiError('OFFER_NOT_OPEN' as any, 'This offer has already ended or changed.', 409)
      )
      await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-58-4',
          courierId: 'c-4',
          offeredAt: '2026-12-01T10:05:00.000Z',
        })
      )
      expect(mockGetDelivery).toHaveBeenCalledTimes(3)
      expect(mockGetDeliveryEvents).toHaveBeenCalledTimes(3)

      subDelivery.unsubscribe()
      subEvents.unsubscribe()
    })

    it('exports useLazyGetDeliveryQuery for the Withdraw dialog lazy load (spec 0069, AC-3)', () => {
      expect(typeof useLazyGetDeliveryQuery).toBe('function')
    })

    it('sends setRiderOffline: true only when ticked, and omits it when false or absent (spec 0069, AC-4)', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery: DeliveryAdminDto = {
        id: 'del-69-1',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
        riderSetOffline: true,
      } as any

      // 1. setRiderOffline: true -> included in SDK input
      mockWithdrawOffer.mockResolvedValueOnce(mockDelivery)
      const result = await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-69-1',
          courierId: 'c-1',
          offeredAt: '2026-12-10T10:05:00.000Z',
          setRiderOffline: true,
        })
      )
      expect(mockWithdrawOffer).toHaveBeenLastCalledWith({
        id: 'del-69-1',
        deliveryWithdrawOfferAdminInput: {
          courierId: 'c-1',
          offeredAt: '2026-12-10T10:05:00.000Z',
          setRiderOffline: true,
        },
      })
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)

      // 2. setRiderOffline: false -> omitted from SDK input
      mockWithdrawOffer.mockResolvedValueOnce(mockDelivery)
      await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-69-1',
          courierId: 'c-1',
          offeredAt: '2026-12-10T10:05:00.000Z',
          setRiderOffline: false,
        })
      )
      const falseInput = mockWithdrawOffer.mock.calls[mockWithdrawOffer.mock.calls.length - 1][0].deliveryWithdrawOfferAdminInput
      expect('setRiderOffline' in falseInput).toBe(false)
    })

    it('preserves 409 RIDER_HAS_JOB ApiError on rejection (spec 0069, AC-4)', async () => {
      const store = setupTestStore('valid-admin-token')
      const apiError = new ApiError(
        'RIDER_HAS_JOB' as any,
        'This rider has a job in progress, so they are not set Offline.',
        409
      )
      mockWithdrawOffer.mockRejectedValueOnce(apiError)

      const result: any = await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-69-2',
          courierId: 'c-2',
          offeredAt: '2026-12-10T10:05:00.000Z',
          setRiderOffline: true,
        })
      )

      expect(result.error).toBe(apiError)
      expect(result.error.code).toBe('RIDER_HAS_JOB')
      expect(result.data).toBeUndefined()
    })

    it('invalidates couriers tag alongside deliveries and deliveryEvents so rider page drops the offer and refreshes status (spec 0069, AC-4, AC-5)', async () => {
      const { couriersApi } = require('./couriersApi')
      const dispatchedActions: any[] = []
      const store = configureStore({
        reducer: {
          [deliveriesApi.reducerPath]: deliveriesApi.reducer,
          [authSlice.name]: authSlice.reducer,
        },
        middleware: (getDefaultMiddleware) =>
          getDefaultMiddleware({ serializableCheck: false, immutableCheck: false })
            .concat(deliveriesApi.middleware)
            .concat(() => (next) => (action) => {
              dispatchedActions.push(action)
              return next(action)
            }),
        preloadedState: { auth: { accessToken: 'valid-admin-token' } },
      })

      mockGetDeliveries.mockResolvedValue({ data: [], pagination: { total: 0, page: 1, perPage: 10 } })
      mockGetDeliveryEvents.mockResolvedValue([])
      mockWithdrawOffer.mockResolvedValueOnce({ id: 'del-69-3', status: 'ASSIGNING_COURIER', riderSetOffline: true })
      mockPrepareAdminSdk.mockReturnValue({
        deliveries: () => ({
          getDeliveries: mockGetDeliveries,
          getDeliveryEvents: mockGetDeliveryEvents,
          withdrawOffer: mockWithdrawOffer,
        }),
        couriers: () => ({
          getCourierById: jest.fn().mockResolvedValue({ id: 'c-1', status: 'ONLINE', openOffers: [] }),
        }),
      })

      await store.dispatch(deliveriesApi.endpoints.getDeliveries.initiate({}))
      await store.dispatch(deliveriesApi.endpoints.getDeliveryEvents.initiate({ deliveryId: 'del-69-3' }))
      await store.dispatch(couriersApi.endpoints.getCourier.initiate({ id: 'c-1' }))
      dispatchedActions.length = 0

      await store.dispatch(
        deliveriesApi.endpoints.withdrawOffer.initiate({
          deliveryId: 'del-69-3',
          courierId: 'c-1',
          offeredAt: '2026-12-10T10:05:00.000Z',
          setRiderOffline: true,
        })
      )

      const refetchedEndpoints = dispatchedActions
        .filter((a) => a.type === 'api/executeQuery/pending')
        .map((a) => a.meta?.arg?.endpointName)

      expect(refetchedEndpoints).toContain('getDeliveries')
      expect(refetchedEndpoints).toContain('getDeliveryEvents')
      expect(refetchedEndpoints).toContain('getCourier')
    })
  })

  describe('recordFoodOutcome endpoint and SDK route (spec 0081, AC-11)', () => {
    it('exports useRecordFoodOutcomeMutation hook function', () => {
      expect(typeof useRecordFoodOutcomeMutation).toBe('function')
    })

    it('calls sdk.deliveries().recordFoodOutcome with happenedAt for a first RETURNED and omits replaces', async () => {
      const store = setupTestStore('valid-admin-token')
      const mockDelivery = { id: 'del-81-1', status: 'CANCELED', foodOutcome: 'RETURNED' } as DeliveryAdminDto
      mockRecordFoodOutcome.mockResolvedValueOnce(mockDelivery)

      const result = await store.dispatch(
        deliveriesApi.endpoints.recordFoodOutcome.initiate({
          deliveryId: 'del-81-1',
          outcome: 'RETURNED',
          note: 'Rider phone died',
          happenedAt: '2026-01-15T10:30:00.000Z',
        })
      )

      expect(mockPrepareAdminSdk).toHaveBeenCalledWith('valid-admin-token')
      expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
      const callArg = mockRecordFoodOutcome.mock.calls[0][0]
      expect(callArg).toEqual({
        id: 'del-81-1',
        deliveryFoodOutcomeAdminInput: {
          outcome: 'RETURNED',
          note: 'Rider phone died',
          happenedAt: '2026-01-15T10:30:00.000Z',
        },
      })
      expect('replaces' in callArg.deliveryFoodOutcomeAdminInput).toBe(false)
      expect('data' in result ? result.data : undefined).toEqual(mockDelivery)
    })

    it('omits both happenedAt and replaces for NOT_RETURNED, and omits happenedAt for a correction', async () => {
      const store = setupTestStore('valid-admin-token')
      mockRecordFoodOutcome.mockResolvedValue({ id: 'del-81-2', status: 'CANCELED' })

      await store.dispatch(
        deliveriesApi.endpoints.recordFoodOutcome.initiate({
          deliveryId: 'del-81-2',
          outcome: 'NOT_RETURNED',
          note: 'Shop closed',
        })
      )
      const notReturnedInput = mockRecordFoodOutcome.mock.calls[0][0].deliveryFoodOutcomeAdminInput
      expect(notReturnedInput).toEqual({ outcome: 'NOT_RETURNED', note: 'Shop closed' })
      expect('happenedAt' in notReturnedInput).toBe(false)
      expect('replaces' in notReturnedInput).toBe(false)

      await store.dispatch(
        deliveriesApi.endpoints.recordFoodOutcome.initiate({
          deliveryId: 'del-81-2',
          outcome: 'RETURNED',
          note: 'Shop confirmed return',
          replaces: 'NOT_RETURNED',
        })
      )
      const correctionInput = mockRecordFoodOutcome.mock.calls[1][0].deliveryFoodOutcomeAdminInput
      expect(correctionInput).toEqual({
        outcome: 'RETURNED',
        note: 'Shop confirmed return',
        replaces: 'NOT_RETURNED',
      })
      expect('happenedAt' in correctionInput).toBe(false)
    })

    it('refetches deliveries and delivery events after both success and a 409 refusal (AC-11)', async () => {
      const dispatchedActions: any[] = []
      const store = configureStore({
        reducer: {
          [deliveriesApi.reducerPath]: deliveriesApi.reducer,
          [authSlice.name]: authSlice.reducer,
        },
        middleware: (getDefaultMiddleware) =>
          getDefaultMiddleware({ serializableCheck: false, immutableCheck: false })
            .concat(deliveriesApi.middleware)
            .concat(() => (next) => (action) => {
              dispatchedActions.push(action)
              return next(action)
            }),
        preloadedState: { auth: { accessToken: 'valid-admin-token' } },
      })

      mockGetDelivery.mockResolvedValue({ id: 'del-81-3', status: 'CANCELED' })
      mockGetDeliveries.mockResolvedValue({ data: [], pagination: { total: 0, page: 1, perPage: 10 } })
      mockGetDeliveryEvents.mockResolvedValue([])

      await store.dispatch(deliveriesApi.endpoints.getDelivery.initiate({ id: 'del-81-3' }))
      await store.dispatch(deliveriesApi.endpoints.getDeliveries.initiate({}))
      await store.dispatch(deliveriesApi.endpoints.getDeliveryEvents.initiate({ deliveryId: 'del-81-3' }))

      // 1. After a 409 refusal, deliveries and delivery events are read again
      const refusal = new ApiError(
        'FOOD_ALREADY_RECORDED' as any,
        'What happened to the food is already recorded.',
        409
      )
      mockRecordFoodOutcome.mockRejectedValueOnce(refusal)
      dispatchedActions.length = 0

      const failedResult: any = await store.dispatch(
        deliveriesApi.endpoints.recordFoodOutcome.initiate({
          deliveryId: 'del-81-3',
          outcome: 'NOT_RETURNED',
          note: 'Shop closed',
        })
      )

      expect(failedResult.error).toBe(refusal)
      const refetchedAfterRefusal = dispatchedActions
        .filter((a) => a.type === 'api/executeQuery/pending')
        .map((a) => a.meta?.arg?.endpointName)
      expect(refetchedAfterRefusal).toContain('getDelivery')
      expect(refetchedAfterRefusal).toContain('getDeliveries')
      expect(refetchedAfterRefusal).toContain('getDeliveryEvents')

      // 2. After success, deliveries and delivery events are read again
      mockRecordFoodOutcome.mockResolvedValueOnce({ id: 'del-81-3', status: 'CANCELED', foodOutcome: 'RETURNED' })
      dispatchedActions.length = 0

      await store.dispatch(
        deliveriesApi.endpoints.recordFoodOutcome.initiate({
          deliveryId: 'del-81-3',
          outcome: 'RETURNED',
          note: 'Returned',
          replaces: 'NOT_RETURNED',
        })
      )

      const refetchedAfterSuccess = dispatchedActions
        .filter((a) => a.type === 'api/executeQuery/pending')
        .map((a) => a.meta?.arg?.endpointName)
      expect(refetchedAfterSuccess).toContain('getDelivery')
      expect(refetchedAfterSuccess).toContain('getDeliveries')
      expect(refetchedAfterSuccess).toContain('getDeliveryEvents')
    })

    it('SDK posts to /api/admin/v1/deliveries/{id}/food-outcome with JSON body and bearer token', async () => {
      const captured: { url: string; init: RequestInit }[] = []
      const responsePayload = {
        id: 'del/81',
        status: 'CANCELED',
        currencyCode: 'EUR',
        foodOutcome: 'RETURNED',
        foodOutcomeAt: '2026-12-22T12:15:00.000Z',
        createdAt: '2026-12-22T09:00:00.000Z',
        updatedAt: '2026-12-22T12:15:00.000Z',
      }
      const mockResponse: any = {
        ok: true,
        status: 200,
        headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
        json: () => Promise.resolve(responsePayload),
        clone() {
          return mockResponse
        },
      }
      const sdk = new BackendAdminSdk({
        basePath: 'https://coop.example',
        accessToken: 'admin-jwt-81',
        fetchApi: ((url: string, init: RequestInit) => {
          captured.push({ url, init })
          return Promise.resolve(mockResponse)
        }) as unknown as typeof fetch,
      })

      const dto = await sdk.deliveries().recordFoodOutcome({
        id: 'del/81',
        deliveryFoodOutcomeAdminInput: {
          outcome: 'RETURNED',
          note: 'Left at shop',
          happenedAt: '2026-12-22T10:30:00.000Z',
        },
      })

      expect(captured).toHaveLength(1)
      expect(captured[0]?.url).toBe('https://coop.example/api/admin/v1/deliveries/del%2F81/food-outcome')
      expect(captured[0]?.init.method).toBe('POST')
      expect((captured[0]?.init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
      expect((captured[0]?.init.headers as Record<string, string>)['Authorization']).toBe('Bearer admin-jwt-81')
      expect(JSON.parse(String(captured[0]?.init.body))).toEqual({
        outcome: 'RETURNED',
        note: 'Left at shop',
        happenedAt: '2026-12-22T10:30:00.000Z',
      })
      expect(dto.id).toBe('del/81')
      expect(dto.foodOutcome).toBe('RETURNED')
    })
  })
})
