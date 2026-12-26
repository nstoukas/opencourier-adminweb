import type { BaseQueryApi } from '@reduxjs/toolkit/query'
import type {
  BackendAdminSdk,
  LocalDateTimeAdminInput,
  WeatherSupplementAdminDto,
  WeatherSupplementPeriodAdminDto,
  WeatherSupplementSwitchOnAdminInput,
} from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

type SupplementCalls = ReturnType<BackendAdminSdk['weatherSupplement']>

// One call with the signed in admin's token: its answer, or the refusal in the shape RTK Query keeps.
// `<T>` is the answer's type, taken from the call that is passed in.
async function ask<T>(api: BaseQueryApi, call: (supplement: SupplementCalls) => Promise<T>) {
  try {
    const { accessToken } = (api.getState() as AppState).auth
    return { data: await call(prepareAdminSdk(accessToken || '').weatherSupplement()) }
  } catch (error) {
    return { error: handleBackendError(error, api) }
  }
}

// The harsh weather supplement (spec 0112). A change that was refused reads the state again too (RTK Query does that for
// `invalidatesTags` on both outcomes), so when another admin was first the panel shows what they did (AC-6).
const weatherSupplementApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getWeatherSupplement: build.query<WeatherSupplementAdminDto, void>({
      queryFn: (_, api) => ask(api, (supplement) => supplement.current()),
      providesTags: [Tags.weatherSupplement],
    }),
    getWeatherSupplementPeriods: build.query<WeatherSupplementPeriodAdminDto[], void>({
      queryFn: (_, api) => ask(api, (supplement) => supplement.periods()),
      providesTags: [Tags.weatherSupplement],
    }),
    switchOnWeatherSupplement: build.mutation<WeatherSupplementPeriodAdminDto, WeatherSupplementSwitchOnAdminInput>({
      queryFn: (input, api) => ask(api, (supplement) => supplement.switchOn(input)),
      invalidatesTags: [Tags.weatherSupplement],
    }),
    changeWeatherSupplementEnd: build.mutation<
      WeatherSupplementPeriodAdminDto,
      { id: string; endsOn: LocalDateTimeAdminInput | null }
    >({
      queryFn: ({ id, endsOn }, api) => ask(api, (supplement) => supplement.changeEnd(id, endsOn)),
      invalidatesTags: [Tags.weatherSupplement],
    }),
    switchOffWeatherSupplement: build.mutation<WeatherSupplementPeriodAdminDto, { id: string }>({
      queryFn: ({ id }, api) => ask(api, (supplement) => supplement.switchOff(id)),
      invalidatesTags: [Tags.weatherSupplement],
    }),
  }),
})

export const {
  useGetWeatherSupplementQuery,
  useGetWeatherSupplementPeriodsQuery,
  useSwitchOnWeatherSupplementMutation,
  useChangeWeatherSupplementEndMutation,
  useSwitchOffWeatherSupplementMutation,
} = weatherSupplementApi
