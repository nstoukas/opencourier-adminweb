import { WeatherSupplementApi } from './WeatherSupplementApi'
import { Configuration } from '../runtime'
import { BackendAdminSdk } from '../backend-admin-sdk'
import type {
  WeatherSupplementAdminDto,
  WeatherSupplementPeriodAdminDto,
  WeatherSupplementSwitchOnAdminInput,
} from './WeatherSupplementApi'

// Minimal fetch Response stub matching what BaseAPI/JSONApiResponse reads.
function createMockResponse(body: unknown, status = 200): Response {
  return {
    status,
    headers: {
      get: (header: string) => (header.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
    clone: function () {
      return this
    },
  } as unknown as Response
}

describe('WeatherSupplementApi (spec 0112, AC-2, AC-3, AC-4, AC-20)', () => {
  const mockFetch = jest.fn()
  let api: WeatherSupplementApi

  const samplePeriod: WeatherSupplementPeriodAdminDto = {
    id: 'ws-period-1',
    weather: 'RAIN',
    percent: 20,
    startsAt: '2026-07-15T12:00:00Z',
    endsAt: '2026-07-15T14:00:00Z',
    endedAt: null,
    startedBy: 'Eleni',
    endedBy: null,
    endChanges: [],
  }

  beforeEach(() => {
    jest.clearAllMocks()
    const config = new Configuration({
      fetchApi: mockFetch,
      basePath: 'http://localhost:3000',
      accessToken: () => Promise.resolve('test-admin-bearer-token'),
    })
    api = new WeatherSupplementApi(config)
  })

  it('current: sends GET /api/admin/v1/weather-supplement with bearer auth and parses response', async () => {
    const answer: WeatherSupplementAdminDto = { percentSetting: 20, current: samplePeriod }
    mockFetch.mockResolvedValueOnce(createMockResponse(answer, 200))

    const result = await api.current()

    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/weather-supplement')
    expect(init.method).toBe('GET')
    expect(init.headers['Authorization']).toBe('Bearer test-admin-bearer-token')
    expect(result).toEqual(answer)
  })

  it('periods: sends GET /api/admin/v1/weather-supplement/periods with bearer auth', async () => {
    mockFetch.mockResolvedValueOnce(createMockResponse([samplePeriod], 200))

    const result = await api.periods()

    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/weather-supplement/periods')
    expect(init.method).toBe('GET')
    expect(init.headers['Authorization']).toBe('Bearer test-admin-bearer-token')
    expect(result).toEqual([samplePeriod])
  })

  it('switchOn: sends POST with exact weather and endsOn (including endsOn: null)', async () => {
    mockFetch.mockResolvedValueOnce(createMockResponse(samplePeriod, 201))
    const withEnd: WeatherSupplementSwitchOnAdminInput = {
      weather: 'RAIN',
      endsOn: { date: '2026-07-15', time: '17:00' },
    }

    const first = await api.switchOn(withEnd)
    const [url1, init1] = mockFetch.mock.calls[0]
    expect(url1).toBe('http://localhost:3000/api/admin/v1/weather-supplement')
    expect(init1.method).toBe('POST')
    expect(init1.headers['Content-Type']).toBe('application/json')
    expect(init1.headers['Authorization']).toBe('Bearer test-admin-bearer-token')
    expect(JSON.parse(init1.body)).toStrictEqual(withEnd)
    expect(first).toEqual(samplePeriod)

    // Without an end time: endsOn must be sent as null.
    const openPeriod = { ...samplePeriod, endsAt: null, weather: 'WIND' as const }
    mockFetch.mockResolvedValueOnce(createMockResponse(openPeriod, 201))
    const withoutEnd: WeatherSupplementSwitchOnAdminInput = { weather: 'WIND', endsOn: null }

    const second = await api.switchOn(withoutEnd)
    const [, init2] = mockFetch.mock.calls[1]
    expect(JSON.parse(init2.body)).toStrictEqual({ weather: 'WIND', endsOn: null })
    expect(second).toEqual(openPeriod)
  })

  it('changeEnd: sends PUT /:id/end-time with URL-encoded id and { endsOn } (including null to remove it)', async () => {
    mockFetch.mockResolvedValueOnce(createMockResponse(samplePeriod, 200))
    const rawId = 'ws/special #42'
    await api.changeEnd(rawId, { date: '2026-07-15', time: '19:00' })

    const [url1, init1] = mockFetch.mock.calls[0]
    expect(url1).toBe('http://localhost:3000/api/admin/v1/weather-supplement/ws%2Fspecial%20%2342/end-time')
    expect(init1.method).toBe('PUT')
    expect(init1.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init1.body)).toStrictEqual({ endsOn: { date: '2026-07-15', time: '19:00' } })

    // Removing the end time still sends `{ endsOn: null }` explicitly.
    mockFetch.mockResolvedValueOnce(createMockResponse({ ...samplePeriod, endsAt: null }, 200))
    await api.changeEnd('ws-period-1', null)
    const [url2, init2] = mockFetch.mock.calls[1]
    expect(url2).toBe('http://localhost:3000/api/admin/v1/weather-supplement/ws-period-1/end-time')
    expect(JSON.parse(init2.body)).toStrictEqual({ endsOn: null })
  })

  it('switchOff: sends POST /:id/end with URL-encoded id', async () => {
    const ended: WeatherSupplementPeriodAdminDto = {
      ...samplePeriod,
      endedAt: '2026-07-15T13:00:00Z',
      endedBy: 'Nikos',
    }
    mockFetch.mockResolvedValueOnce(createMockResponse(ended, 200))

    const result = await api.switchOff('ws/id #9')

    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/weather-supplement/ws%2Fid%20%239/end')
    expect(init.method).toBe('POST')
    expect(init.headers['Authorization']).toBe('Bearer test-admin-bearer-token')
    expect(result).toEqual(ended)
  })

  it('omits Authorization header when accessToken is not configured', async () => {
    const unauthedApi = new WeatherSupplementApi(
      new Configuration({ fetchApi: mockFetch, basePath: 'http://localhost:3000' }),
    )
    mockFetch.mockResolvedValueOnce(createMockResponse({ percentSetting: 0, current: null }, 200))

    await unauthedApi.current()

    const [, init] = mockFetch.mock.calls[0]
    expect(init.headers['Authorization']).toBeUndefined()
  })

  it('BackendAdminSdk exposes weatherSupplement() returning WeatherSupplementApi', () => {
    const sdk = new BackendAdminSdk(new Configuration({ basePath: 'http://localhost:3000' }))
    expect(sdk.weatherSupplement()).toBeInstanceOf(WeatherSupplementApi)
  })
})
