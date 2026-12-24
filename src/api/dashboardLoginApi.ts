import type {
  DashboardLoginAdminDto,
  DashboardLoginChangeAdminDto,
  DashboardLoginCreateAdminInput,
  DashboardRole,
} from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// Every write asks again for the logins and their changes, and for the History page's list of names (`me`). A refused one
// too: the page was then older than the login.
const LOGIN_TAGS = [Tags.dashboardLogins, Tags.me]

// Spec 0108: the Logins page. Admins only.
const dashboardLoginApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getDashboardLogins: build.query<DashboardLoginAdminDto[], void>({
      queryFn: async (_, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dashboardLogins().list() }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.dashboardLogins, Tags.me],
    }),
    getDashboardLoginChanges: build.query<DashboardLoginChangeAdminDto[], { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dashboardLogins().changes(id) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.dashboardLogins, Tags.me],
    }),
    createDashboardLogin: build.mutation<DashboardLoginAdminDto, DashboardLoginCreateAdminInput>({
      queryFn: async (input, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          return { data: await prepareAdminSdk(accessToken || '').dashboardLogins().create(input) }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: LOGIN_TAGS,
    }),
    // The four below give back `null`, not undefined, which RTK Query would log as an error.
    closeDashboardLogin: build.mutation<null, { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          await prepareAdminSdk(accessToken || '').dashboardLogins().close(id)
          return { data: null }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: LOGIN_TAGS,
    }),
    reopenDashboardLogin: build.mutation<null, { id: string; password: string }>({
      queryFn: async ({ id, password }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          await prepareAdminSdk(accessToken || '').dashboardLogins().reopen(id, password)
          return { data: null }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: LOGIN_TAGS,
    }),
    changeDashboardLoginRole: build.mutation<null, { id: string; role: DashboardRole }>({
      queryFn: async ({ id, role }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          await prepareAdminSdk(accessToken || '').dashboardLogins().changeRole(id, role)
          return { data: null }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: LOGIN_TAGS,
    }),
    setDashboardLoginPassword: build.mutation<null, { id: string; password: string }>({
      queryFn: async ({ id, password }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          await prepareAdminSdk(accessToken || '').dashboardLogins().setPassword(id, password)
          return { data: null }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: LOGIN_TAGS,
    }),
  }),
})

export const {
  useGetDashboardLoginsQuery,
  useGetDashboardLoginChangesQuery,
  useCreateDashboardLoginMutation,
  useCloseDashboardLoginMutation,
  useReopenDashboardLoginMutation,
  useChangeDashboardLoginRoleMutation,
  useSetDashboardLoginPasswordMutation,
} = dashboardLoginApi
