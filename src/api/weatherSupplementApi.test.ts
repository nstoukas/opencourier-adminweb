import { configureStore, type AnyAction } from '@reduxjs/toolkit'
import { api as baseApi, prepareAdminSdk } from '.'
import {
  useGetWeatherSupplementQuery,
  useGetWeatherSupplementPeriodsQuery,
  useSwitchOnWeatherSupplementMutation,
  useChangeWeatherSupplementEndMutation,
  useSwitchOffWeatherSupplementMutation,
} from './weatherSupplementApi'
import { Tags } from './utils/tags'
import { authSlice } from '@/modules/auth/slices/authSlice'
import { ApiError } from '../backend-admin-sdk'
import type { WeatherSupplementAdminDto, WeatherSupplementPeriodAdminDto } from '../backend-admin-sdk'

jest.mock('.', () => {
  const actual = jest.requireActual('.')
  return { ...actual, prepareAdminSdk: jest.fn() }
})

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

function setupStore(accessToken: string | null = 'admin-token', onAction?: (action: AnyAction) => void) {
  return configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      [authSlice.name]: authSlice.reducer,
    },
    middleware: (getDefaultMiddleware) => {
      const mw = getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(baseApi.middleware)
      if (!onAction) return mw
      return mw.concat(() => (next) => (action: any) => {
        onAction(action)
        return next(action)
      })
    },
    preloadedState: { auth: { accessToken } },
  })
}

// Helper to access the injected endpoints on baseApi without changing production exports.
const endpoints = baseApi.endpoints as unknown as {
  getWeatherSupplement: { initiate: () => any }
  getWeatherSupplementPeriods: { initiate: () => any }
  switchOnWeatherSupplement: { initiate: (arg: any) => any }
  changeWeatherSupplementEnd: { initiate: (arg: any) => any }
  switchOffWeatherSupplement: { initiate: (arg: any) => any }
}

describe('weatherSupplementApi (spec 0112, AC-2, AC-4, AC-6, AC-20)', () => {
  const sdkMock = {
    current: jest.fn(),
    periods: jest.fn(),
    switchOn: jest.fn(),
    changeEnd: jest.fn(),
    switchOff: jest.fn(),
  }

  const samplePeriod: WeatherSupplementPeriodAdminDto = {
    id: 'ws-1',
    weather: 'RAIN',
    percent: 20,
    startsAt: '2026-07-15T12:00:00Z',
    endsAt: '2026-07-15T14:00:00Z',
    endedAt: null,
    startedBy: 'Eleni',
    endedBy: null,
    endChanges: [],
  }

  const sampleState: WeatherSupplementAdminDto = { percentSetting: 20, current: samplePeriod }

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ weatherSupplement: () => sdkMock })
    sdkMock.current.mockResolvedValue(sampleState)
    sdkMock.periods.mockResolvedValue([samplePeriod])
    sdkMock.switchOn.mockResolvedValue(samplePeriod)
    sdkMock.changeEnd.mockResolvedValue(samplePeriod)
    sdkMock.switchOff.mockResolvedValue({ ...samplePeriod, endedAt: '2026-07-15T13:00:00Z', endedBy: 'Eleni' })
  })

  it('exports all five React hooks and defines Tags.weatherSupplement', () => {
    expect(typeof useGetWeatherSupplementQuery).toBe('function')
    expect(typeof useGetWeatherSupplementPeriodsQuery).toBe('function')
    expect(typeof useSwitchOnWeatherSupplementMutation).toBe('function')
    expect(typeof useChangeWeatherSupplementEndMutation).toBe('function')
    expect(typeof useSwitchOffWeatherSupplementMutation).toBe('function')
    expect(Tags.weatherSupplement).toBe('WeatherSupplement')
    expect(Tags.tagTypes).toContain('WeatherSupplement')
  })

  it('getWeatherSupplement calls sdk.weatherSupplement().current() with stored token and handles errors', async () => {
    const store = setupStore('tok-1')
    const ok = await store.dispatch(endpoints.getWeatherSupplement.initiate())
    expect(mockPrepareAdminSdk).toHaveBeenCalledWith('tok-1')
    expect(sdkMock.current).toHaveBeenCalledTimes(1)
    expect(ok.data).toEqual(sampleState)

    const storeErr = setupStore('tok-2')
    sdkMock.current.mockRejectedValueOnce(new ApiError('FORBIDDEN' as any, 'Forbidden', 403))
    const fail = await storeErr.dispatch(endpoints.getWeatherSupplement.initiate())
    expect(fail.error).toBeDefined()
    expect(fail.data).toBeUndefined()
  })

  it('getWeatherSupplementPeriods calls sdk.weatherSupplement().periods()', async () => {
    const store = setupStore('tok-1')
    const result = await store.dispatch(endpoints.getWeatherSupplementPeriods.initiate())
    expect(sdkMock.periods).toHaveBeenCalledTimes(1)
    expect(result.data).toEqual([samplePeriod])
  })

  it('switchOnWeatherSupplement calls sdk.switchOn and refetches both current and periods (on success and on 409 refusal)', async () => {
    const actions: AnyAction[] = []
    const store = setupStore('tok-on', (action) => actions.push(action))

    await store.dispatch(endpoints.getWeatherSupplement.initiate())
    await store.dispatch(endpoints.getWeatherSupplementPeriods.initiate())
    actions.length = 0

    const input = { weather: 'RAIN', endsOn: { date: '2026-07-15', time: '17:00' } }
    const ok = await store.dispatch(endpoints.switchOnWeatherSupplement.initiate(input))
    expect(sdkMock.switchOn).toHaveBeenCalledWith(input)
    expect('data' in ok ? ok.data : undefined).toEqual(samplePeriod)

    const refetchedOnOk = actions
      .filter((a) => a.type === 'api/executeQuery/pending')
      .map((a) => a.meta?.arg?.endpointName)
    expect(refetchedOnOk).toContain('getWeatherSupplement')
    expect(refetchedOnOk).toContain('getWeatherSupplementPeriods')

    // AC-6: when another admin was first (409 ALREADY_ON), invalidatesTags still runs so the panel reads the new state.
    actions.length = 0
    sdkMock.switchOn.mockRejectedValueOnce(
      new ApiError('WEATHER_SUPPLEMENT_ALREADY_ON' as any, 'The harsh weather supplement is already on.', 409),
    )
    const refused = await store.dispatch(endpoints.switchOnWeatherSupplement.initiate(input))
    expect('error' in refused ? refused.error : undefined).toBeDefined()

    const refetchedOnRefusal = actions
      .filter((a) => a.type === 'api/executeQuery/pending')
      .map((a) => a.meta?.arg?.endpointName)
    expect(refetchedOnRefusal).toContain('getWeatherSupplement')
  })

  it('changeWeatherSupplementEnd calls sdk.changeEnd(id, endsOn) and invalidates weatherSupplement', async () => {
    const actions: AnyAction[] = []
    const store = setupStore('tok-end', (action) => actions.push(action))

    await store.dispatch(endpoints.getWeatherSupplement.initiate())
    actions.length = 0

    await store.dispatch(endpoints.changeWeatherSupplementEnd.initiate({ id: 'ws-1', endsOn: null }))
    expect(sdkMock.changeEnd).toHaveBeenCalledWith('ws-1', null)

    const refetched = actions
      .filter((a) => a.type === 'api/executeQuery/pending')
      .map((a) => a.meta?.arg?.endpointName)
    expect(refetched).toContain('getWeatherSupplement')
  })

  it('switchOffWeatherSupplement calls sdk.switchOff(id) and invalidates weatherSupplement', async () => {
    const actions: AnyAction[] = []
    const store = setupStore('tok-off', (action) => actions.push(action))

    await store.dispatch(endpoints.getWeatherSupplement.initiate())
    actions.length = 0

    await store.dispatch(endpoints.switchOffWeatherSupplement.initiate({ id: 'ws-1' }))
    expect(sdkMock.switchOff).toHaveBeenCalledWith('ws-1')

    const refetched = actions
      .filter((a) => a.type === 'api/executeQuery/pending')
      .map((a) => a.meta?.arg?.endpointName)
    expect(refetched).toContain('getWeatherSupplement')
  })
})
