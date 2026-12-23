import type { AddressSearchResultAdminDto } from '../backend-admin-sdk'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// Spec 0105 (AC-1, AC-8): an address looked up in the co-op's own address service. A mutation, though it changes
// nothing: it runs on a press, never on its own, and no answer is kept to show again.
const addressSearchApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    searchAddress: build.mutation<AddressSearchResultAdminDto[], { q: string }>({
      queryFn: async ({ q }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return {
            data: await prepareAdminSdk(accessToken || '')
              .addressSearch()
              .search({ q }),
          }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
    }),
  }),
})

export const { useSearchAddressMutation } = addressSearchApi
