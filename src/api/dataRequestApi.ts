import type {
  DataCopyFormat,
  DataCopyLanguage,
  DataRequestAdminDto,
  DataRequestDetailsAdminDto,
  DataRequestDueAdminDto,
  DataRequestErasedAdminDto,
  DataRequestOpenAdminInput,
  DataRequestOutcome,
  DataRequestPageAdminDto,
  DataRequestRefusalReason,
  DataRequestStatus,
} from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// Spec 0078 (AC-13 to AC-20): people's requests about their data. Every act changes the list, the sidebar count and
// the request's own page (its record of acts), so each one invalidates the one tag they all read.
const dataRequestApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getDataRequests: build.query<DataRequestPageAdminDto, { status: DataRequestStatus; page: number; perPage: number }>({
      queryFn: async ({ status, page, perPage }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().list(status, page, perPage) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.dataRequests],
    }),
    getDataRequestsDue: build.query<DataRequestDueAdminDto, void>({
      queryFn: async (_arg, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().due() }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.dataRequests],
    }),
    // Reading an open customer request searches for them; the server records the look.
    getDataRequest: build.query<DataRequestDetailsAdminDto, { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().details(id) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.dataRequests],
    }),
    openDataRequest: build.mutation<DataRequestAdminDto, DataRequestOpenAdminInput>({
      queryFn: async (input, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().open(input) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.dataRequests],
    }),
    confirmDataRequestIdentity: build.mutation<DataRequestAdminDto, { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().confirmIdentity(id) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.dataRequests],
    }),
    eraseDataRequest: build.mutation<DataRequestErasedAdminDto, { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().erase(id) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      // Row 300: an erase can take a rider's or a restaurant's login, and their own page decides its buttons by it.
      invalidatesTags: [Tags.dataRequests, Tags.couriers, Tags.courierAccount, Tags.partners],
    }),
    closeDataRequest: build.mutation<
      DataRequestAdminDto,
      { id: string; outcome: DataRequestOutcome; refusalReason: DataRequestRefusalReason | null }
    >({
      queryFn: async ({ id, outcome, refusalReason }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dataRequests().close(id, outcome, refusalReason) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.dataRequests],
    }),
  }),
})

export const {
  useGetDataRequestsQuery,
  useGetDataRequestsDueQuery,
  useGetDataRequestQuery,
  useOpenDataRequestMutation,
  useConfirmDataRequestIdentityMutation,
  useEraseDataRequestMutation,
  useCloseDataRequestMutation,
} = dataRequestApi

// The file is not kept in the store (a Blob is not serialisable): the page asks the SDK directly with the same token,
// on the admin's click only, since every download is recorded. Then it reads the request again.
export async function downloadDataCopy(
  accessToken: string,
  input: { id: string; format: DataCopyFormat; language: DataCopyLanguage }
): Promise<Blob> {
  return prepareAdminSdk(accessToken).dataRequests().copy(input.id, input.format, input.language)
}

export const refreshDataRequests = () => dataRequestApi.util.invalidateTags([Tags.dataRequests])
