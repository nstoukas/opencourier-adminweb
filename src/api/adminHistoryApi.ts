import type { AdminAccountDto, AdminHistoryPageDto, AdminHistoryRequest } from '../backend-admin-sdk'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'
import { Tags } from '@/api/utils/tags'

// Spec 0107: the History page's lines and the admins its picker lists.
const adminHistoryApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getAdminHistory: build.query<AdminHistoryPageDto, AdminHistoryRequest>({
      queryFn: async (request, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').adminHistory().getHistory(request) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      // `me`: an admin who changes their own name sees it here at once, as the other labels do.
      providesTags: [Tags.deliveryEvents, Tags.me],
    }),
    getAdmins: build.query<AdminAccountDto[], void>({
      queryFn: async (_, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').adminHistory().getAdmins() }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.me],
    }),
  }),
})

export const { useGetAdminHistoryQuery, useGetAdminsQuery } = adminHistoryApi
