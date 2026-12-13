import type { AdminLabelDto } from '../backend-admin-sdk'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'
import { Tags } from '@/api/utils/tags'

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
      // Row 268: an admin who changes their own display name refetches these, so their new name shows at once.
      providesTags: [Tags.me],
    }),
  }),
})

export const { useGetAdminLabelsQuery } = adminLabelsApi
