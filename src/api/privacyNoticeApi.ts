import type {
  PrivacyNoticeApproveAdminInput,
  PrivacyNoticeAudience,
  PrivacyNoticeDraftAdminInput,
  PrivacyNoticesAdminDto,
  PrivacyNoticeVersionAdminDto,
} from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// Spec 0078 (AC-21 to AC-23): the three privacy notices. A save or an approval changes the one answer the Privacy page
// reads, so both invalidate its tag. Saving Instance configuration changes the markers' values too, which is why the
// page asks for a fresh answer each time it opens (refetchOnMountOrArgChange where it is used).
const privacyNoticeApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getPrivacyNotices: build.query<PrivacyNoticesAdminDto, void>({
      queryFn: async (_arg, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').privacyNotices().list() }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.privacyNotices],
    }),
    saveNoticeDraft: build.mutation<
      PrivacyNoticeVersionAdminDto,
      { audience: PrivacyNoticeAudience; input: PrivacyNoticeDraftAdminInput }
    >({
      queryFn: async ({ audience, input }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').privacyNotices().saveDraft(audience, input) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.privacyNotices],
    }),
    approveNotice: build.mutation<
      PrivacyNoticeVersionAdminDto,
      { audience: PrivacyNoticeAudience; input: PrivacyNoticeApproveAdminInput }
    >({
      queryFn: async ({ audience, input }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').privacyNotices().approve(audience, input) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.privacyNotices],
    }),
  }),
})

export const { useGetPrivacyNoticesQuery, useSaveNoticeDraftMutation, useApproveNoticeMutation } = privacyNoticeApi
