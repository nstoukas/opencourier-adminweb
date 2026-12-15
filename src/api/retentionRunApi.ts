import type { RetentionRunsAdminDto } from '../backend-admin-sdk'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// Spec 0078 (AC-3, AC-12): how the jobs that erase personal data on their own are doing. The Privacy page and its
// sidebar mark read this one answer. No tag: nothing an admin does here changes it, only the jobs do.
const retentionRunApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getRetentionRuns: build.query<RetentionRunsAdminDto, void>({
      queryFn: async (_arg, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').retentionRuns().get()
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
    }),
  }),
})

export const { useGetRetentionRunsQuery } = retentionRunApi
