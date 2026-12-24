import { UserInfoAdminDto, UserAdminDto, EmailLoginAdminInput } from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'
import { tokenIsBeingReplaced, tokenIsKept } from './utils/replacedToken'
import { setAccessToken } from '@/modules/auth/slices/authSlice'

export const authApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    login: build.mutation<UserInfoAdminDto, EmailLoginAdminInput>({
      queryFn: async (emailLoginAdminInput, api) => {
        try {
          const sdk = prepareAdminSdk('')
          const data = await sdk.auth().login({ emailLoginAdminInput })
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
    }),
    getMe: build.query<UserAdminDto, void>({
      queryFn: async (_, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.auth().getMe()
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      providesTags: [Tags.me],
    }),
    // Saves the language chosen in the switch on the admin's own account (spec 0054, AC-2), so the next
    // sign in, on any computer, starts in it. The cookie keeps it for this browser before sign in.
    setLanguage: build.mutation<{ language: string }, 'el' | 'en'>({
      queryFn: async (language, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.auth().setLanguage(language)
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
    }),
    // Row 268: saves the name this admin goes by in audit and history lines. Empty clears it, so the login
    // shows again. `invalidatesTags` refetches "me" and the admin labels, so the new name shows at once.
    setDisplayName: build.mutation<{ displayName: string | null }, string>({
      queryFn: async (displayName, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const sdk = prepareAdminSdk(accessToken || '')
          const data = await sdk.auth().setDisplayName(displayName)
          return { data }
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          }
        }
      },
      invalidatesTags: [Tags.me],
    }),
    // Spec 0108 (AC-18): your own password. The answer's new token takes the old one's place here, so you stay signed in;
    // the chat's live connection follows it by itself (ChatLive). `null`: nobody needs the session as a result.
    changeOwnPassword: build.mutation<null, { currentPassword: string; newPassword: string }>({
      queryFn: async ({ currentPassword, newPassword }, api) => {
        const oldToken = (api.getState() as AppState).auth.accessToken || ''
        tokenIsBeingReplaced(oldToken)
        try {
          const { session } = await prepareAdminSdk(oldToken).auth().changePassword(currentPassword, newPassword)
          api.dispatch(setAccessToken(session?.accessToken ?? null))
          return { data: null }
        } catch (error) {
          tokenIsKept()
          return { error: handleBackendError(error, api) }
        }
      },
    }),
  }),
})

export const { useLoginMutation, useGetMeQuery, useSetLanguageMutation, useSetDisplayNameMutation, useChangeOwnPasswordMutation } = authApi
