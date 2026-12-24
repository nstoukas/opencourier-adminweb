import { BaseQueryFn, createApi, FetchArgs, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { Tags } from '@/api/utils/tags'
import { ApiError, BackendAdminSdk } from '../backend-admin-sdk'
import { newerTokenFromAnotherTab } from './utils/otherTab'
import { isReplacedToken } from './utils/replacedToken'

export const api = createApi({
  reducerPath: 'api',
  // @ts-expect-error Issue with the RTK types
  baseQuery: fetchBaseQuery() as BaseQueryFn<string | FetchArgs, unknown, ApiError>,
  tagTypes: Tags.tagTypes,
  endpoints: () => ({}),
})

export const prepareAdminSdk = (accessToken: string) => {
  const settings = { 
    API_URL: process.env.NEXT_PUBLIC_API_URL?.replace('/v1', '')?.replace(/\/$/, '') ?? ''
  }
  return new BackendAdminSdk({
    basePath: settings.API_URL,
    accessToken: () => accessToken,
    middleware: [
      {
        // Runs on every answer. After you change your own password, a question asked a moment before with the old token
        // comes back 401. That is not a reason to sign you out, so it becomes an ordinary failed try (spec 0108, AC-18). The
        // same when you changed it in another tab of this browser: signing out here would erase that tab's new token.
        post: ({ response }) => {
          if (response.status === 401 && (isReplacedToken(accessToken) || newerTokenFromAnotherTab(accessToken))) {
            // No sentence of its own, so a page shows its usual "could not load" until the next try.
            return Promise.reject(new ApiError('UNKNOWN', '', 409))
          }
          return Promise.resolve()
        },
      },
    ],
  })
}
