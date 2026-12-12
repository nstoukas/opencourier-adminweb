import type { AdminLabelDto } from '../backend-admin-sdk'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// Row 255: who the admins behind some user ids are (a dispatch stop, a shift slot change, a hand offer, a split).
export const adminLabelsApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    // The argument is the ids sorted and joined with commas, so the same set of ids shares one cached answer.
    getAdminLabels: build.query<AdminLabelDto[], string>({
      queryFn: async (idsKey, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').adminLabels().getAdminLabels(idsKey.split(','))
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
    }),
  }),
})

export const { useGetAdminLabelsQuery } = adminLabelsApi
