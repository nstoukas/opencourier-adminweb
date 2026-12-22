import {
  DeliveryAdminDto,
  DeliveryAdminPaginatedDto,
  DeliveryEventAdminDto,
  PartnerWebhookMessageAdminDto,
  DeliveryIssueAdminDto,
  ProductReportAdminDto,
  ProductReportPageAdminDto,
  DeliverySubmitEventAdminInputEventTypeEnum,
} from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { EnumDeliveryEventType } from '../shared-types'
import { handleBackendError } from './utils/api'

export const deliveriesApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getDeliveries: build.query<DeliveryAdminPaginatedDto, any>({
      queryFn: async (params, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getDeliveries(params)
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      providesTags: [Tags.deliveries],
    }),
    getDelivery: build.query<DeliveryAdminDto, { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          if (!id) return { error: null }
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getDelivery({ deliveryId: id })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      providesTags: [Tags.deliveries],
    }),
    /** A Delivery's DeliveryEvent history, oldest first
     *  (opencourier-backend GET /api/admin/v1/deliveries/:deliveryId/events). */
    getDeliveryEvents: build.query<DeliveryEventAdminDto[], { deliveryId: string }>({
      queryFn: async ({ deliveryId }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getDeliveryEvents({ deliveryId })
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.deliveryEvents],
    }),
    // Spec 0079, AC-12: this order's messages to its restaurant's own system, in sequence. Under the events tag, so
    // the page's 30 s poll and a Send again read it again.
    getDeliveryWebhookMessages: build.query<PartnerWebhookMessageAdminDto[], { deliveryId: string }>({
      queryFn: async ({ deliveryId }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getDeliveryWebhookMessages({ deliveryId })
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.deliveryEvents],
    }),
    /** The riders' reports about a Delivery, oldest first (decision 66.11;
     *  opencourier-backend GET /api/admin/v1/deliveries/:deliveryId/issues). */
    getDeliveryIssues: build.query<DeliveryIssueAdminDto[], { deliveryId: string }>({
      queryFn: async ({ deliveryId }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getDeliveryIssues({ deliveryId })
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.deliveryIssues],
    }),
    // Spec 0034, AC-7. The board's list and the delivery page both read this tag, so the row leaves.
    markDeliveryIssueHandled: build.mutation<DeliveryIssueAdminDto, { deliveryId: string; issueId: string }>({
      queryFn: async (args, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').deliveries().markDeliveryIssueHandled(args)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.deliveryIssues],
    }),
    // Spec 0032: product reports, one delivery's and the co-op's open list.
    getDeliveryProductReports: build.query<ProductReportAdminDto[], { deliveryId: string }>({
      queryFn: async ({ deliveryId }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getDeliveryProductReports({ deliveryId })
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.productReports],
    }),
    getProductReports: build.query<ProductReportPageAdminDto, { state: 'open' | 'resolved' | 'all'; page: number; perPage: number }>({
      queryFn: async (params, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().getProductReports(params)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.productReports],
    }),
    createDeliveryProductReport: build.mutation<
      ProductReportAdminDto,
      { deliveryId: string; kind: 'WRONG_ITEM' | 'MISSING_ITEM'; itemName?: string; note?: string }
    >({
      queryFn: async (params, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().createDeliveryProductReport(params)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.productReports, Tags.deliveryEvents],
    }),
    resolveProductReport: build.mutation<ProductReportAdminDto, { id: string; resolution?: string }>({
      queryFn: async (params, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().resolveProductReport(params)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.productReports, Tags.deliveryEvents],
    }),
    submitDeliveryEvent: build.mutation<
      DeliveryAdminDto,
      // cancelledBy only with CANCELED (spec 0015): who asked, which decides a restaurant charge.
      {
        deliveryId: string
        eventType: EnumDeliveryEventType
        courierId?: string
        cancelledBy?: 'RESTAURANT' | 'CUSTOMER' | 'COOP'
        // Row 253: the admin's written reason for a cancel, recorded on the event; left out when empty.
        reason?: string
      }
    >({
      queryFn: async ({ deliveryId, eventType, courierId, cancelledBy, reason }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().submitOrderEvent({
            id: deliveryId,
            deliverySubmitEventAdminInput: {
              deliveryId,
              // `as` narrows the type by hand. adminweb's event list now also holds OFFERED,
              // OFFER_EXPIRED and NO_COURIER_AVAILABLE, which only the platform records; the
              // SDK's submit list rightly lacks them. Callers pass events from the admin menus,
              // which come from STATE_MACHINE filtered by ADMIN_PATH_EVENTS (row 176), and neither
              // lists those three.
              eventType: eventType as DeliverySubmitEventAdminInputEventTypeEnum,
              ...(courierId ? { courierId } : {}),
              ...(cancelledBy ? { cancelledBy } : {}),
              ...(reason ? { reason } : {}),
            },
          })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      invalidatesTags: [Tags.deliveries, Tags.deliveryEvents],
    }),
    /** Manual assign: admin ACCEPTED with courierId (opencourier-backend POST /api/admin/v1/deliveries/:id/submit-event). */
    assignDeliveryToCourier: build.mutation<
      DeliveryAdminDto,
      // confirmOverCapacity: the admin confirmed putting the rider past a full box (spec 0043, AC-6).
      { deliveryId: string; courierId: string; confirmOverCapacity?: boolean }
    >({
      queryFn: async ({ deliveryId, courierId, confirmOverCapacity }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().submitOrderEvent({
            id: deliveryId,
            deliverySubmitEventAdminInput: {
              deliveryId,
              eventType: EnumDeliveryEventType.ACCEPTED,
              courierId,
              confirmOverCapacity,
            },
          })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      invalidatesTags: [Tags.deliveries, Tags.deliveryEvents],
    }),
    /** Admin rider reassignment (opencourier-backend POST /api/admin/v1/deliveries/:id/reassign).
     *  Writes a CourierCompensation row for the dropped rider and emits a REASSIGNED DeliveryEvent.
     *  NOT the same as submit-event: submit-event would move the status and pay nobody. */
    reassignDelivery: build.mutation<
      DeliveryAdminDto,
      {
        deliveryId: string
        courierId: string
        payoutPolicy?: string
        message?: string
        confirmOverCapacity?: boolean
      }
    >({
      queryFn: async ({ deliveryId, courierId, payoutPolicy, message, confirmOverCapacity }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().reassignDelivery({
            id: deliveryId,
            deliveryReassignAdminInput: {
              courierId,
              payoutPolicy,
              message,
              confirmOverCapacity,
            },
          })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      invalidatesTags: [Tags.deliveries, Tags.deliveryEvents],
    }),
    /** Spec 0058: an admin withdraws the open offer they saw (opencourier-backend
     *  POST /api/admin/v1/deliveries/:id/withdraw-offer). A refusal comes back with its code (OFFER_NOT_OPEN). */
    withdrawOffer: build.mutation<
      DeliveryAdminDto,
      { deliveryId: string; courierId: string; offeredAt: string | null; reason?: string; setRiderOffline?: boolean }
    >({
      queryFn: async ({ deliveryId, courierId, offeredAt, reason, setRiderOffline }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().withdrawOffer({
            id: deliveryId,
            deliveryWithdrawOfferAdminInput: {
              courierId,
              offeredAt,
              ...(reason ? { reason } : {}),
              // Spec 0069 (AC-4): sent only when ticked.
              ...(setRiderOffline ? { setRiderOffline: true } : {}),
            },
          })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      // Spec 0069: the rider may be set Offline, and their page lists their open offers.
      invalidatesTags: [Tags.deliveries, Tags.deliveryEvents, Tags.couriers],
    }),
    /** Spec 0055: an admin marks a picked up delivery delivered for its rider (opencourier-backend
     *  POST /api/admin/v1/deliveries/:id/finish-for-rider): one ordinary drop off, the admin's, so the rider is
     *  paid as if they had swiped it. A refusal comes back with its code (FINISH_*), and FINISH_ALREADY_MOVED
     *  carries `riderSetOffline`. */
    finishForRider: build.mutation<
      DeliveryAdminDto,
      { deliveryId: string; reason: string; deliveredAt: string; setRiderOffline: boolean }
    >({
      queryFn: async ({ deliveryId, reason, deliveredAt, setRiderOffline }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().finishForRider({
            id: deliveryId,
            deliveryFinishForRiderAdminInput: { reason, deliveredAt, setRiderOffline },
          })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      // The finish can set the rider Offline, so the riders' pages are read again too.
      invalidatesTags: [Tags.deliveries, Tags.deliveryEvents, Tags.couriers],
    }),
    /** Spec 0081: an admin records, for the rider, what happened to food cancelled after pickup (opencourier-backend
     *  POST /api/admin/v1/deliveries/:id/food-outcome). Returned pays the rider's trip back. `happenedAt` goes only
     *  with a first RETURNED, `replaces` only with a correction. A refusal comes back with its code (FOOD_*). */
    recordFoodOutcome: build.mutation<
      DeliveryAdminDto,
      { deliveryId: string; outcome: 'RETURNED' | 'NOT_RETURNED'; note: string; happenedAt?: string; replaces?: 'NOT_RETURNED' }
    >({
      queryFn: async ({ deliveryId, outcome, note, happenedAt, replaces }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.deliveries().recordFoodOutcome({
            id: deliveryId,
            deliveryFoodOutcomeAdminInput: {
              outcome,
              note,
              ...(happenedAt ? { happenedAt } : {}),
              ...(replaces ? { replaces } : {}),
            },
          })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      // RTK Query reads these again after a refusal too, so the page shows the answer that won (AC-11).
      invalidatesTags: [Tags.deliveries, Tags.deliveryEvents],
    }),
  }),
})

export const {
  useGetDeliveriesQuery,
  useGetDeliveryQuery,
  // Spec 0069: the Withdraw dialog loads its delivery when it opens from the board or a rider's page.
  useLazyGetDeliveryQuery,
  useGetDeliveryEventsQuery,
  useGetDeliveryWebhookMessagesQuery,
  useGetDeliveryIssuesQuery,
  useGetDeliveryProductReportsQuery,
  useGetProductReportsQuery,
  useCreateDeliveryProductReportMutation,
  useResolveProductReportMutation,
  useSubmitDeliveryEventMutation,
  useAssignDeliveryToCourierMutation,
  useMarkDeliveryIssueHandledMutation,
  useReassignDeliveryMutation,
  useFinishForRiderMutation,
  useRecordFoodOutcomeMutation,
  useWithdrawOfferMutation,
} = deliveriesApi
