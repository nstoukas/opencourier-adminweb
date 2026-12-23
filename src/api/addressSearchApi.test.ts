// Spec 0105 (AC-1, AC-8): the admin's address search, checked at the fetch boundary: the real RTK Query endpoint and
// the real SDK, with only `fetch` faked.
import { configureStore } from '@reduxjs/toolkit'
import { api } from '.'
import './addressSearchApi'
import { authSlice } from '@/modules/auth/slices/authSlice'

const FOUND = [
  { place_id: 7, lat: '39.36', lon: '22.94', display_name: 'Ερμού, Βόλος', address: { road: 'Ερμού' } },
]

// Only what the SDK reads of a fetch Response; jsdom has none of its own.
function answer(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(body),
    clone() {
      return this
    },
  } as unknown as Response
}

const fetchMock = jest.fn()
const originalFetch = global.fetch
const originalUrl = process.env.NEXT_PUBLIC_API_URL

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
  process.env.NEXT_PUBLIC_API_URL = 'http://localhost:3000'
})
afterAll(() => {
  global.fetch = originalFetch
  process.env.NEXT_PUBLIC_API_URL = originalUrl
})

function setup() {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer, [authSlice.name]: authSlice.reducer },
    middleware: (defaults) => defaults({ serializableCheck: false }).concat(api.middleware),
    preloadedState: { auth: { accessToken: 'admin-token-105' } },
  })
  // `endpoints` is typed without the injected ones here, so this names the one the import above added.
  const endpoint = (api.endpoints as any).searchAddress
  const run = (q: string): Promise<any> => store.dispatch(endpoint.initiate({ q })).unwrap()
  return { store, run }
}

describe('the address search request (AC-1)', () => {
  it('is a GET of the admin route with the bearer token and no body, and answers the places', async () => {
    fetchMock.mockResolvedValue(answer(200, FOUND))

    await expect(setup().run('Ερμού')).resolves.toEqual(FOUND)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`http://localhost:3000/api/admin/v1/address-search?q=${encodeURIComponent('Ερμού')}`)
    expect(init.method).toBe('GET')
    expect(init.headers.Authorization).toBe('Bearer admin-token-105')
    expect(init.body).toBeUndefined()
  })

  it('encodes what was typed, so it stays one value of q', async () => {
    fetchMock.mockResolvedValue(answer(200, []))
    const typed = 'Ermou 3 & 5 #2 +limit=50?'

    await setup().run(typed)

    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.pathname).toBe('/api/admin/v1/address-search')
    expect(Array.from(url.searchParams.entries())).toEqual([['q', typed]])
    expect(url.hash).toBe('')
  })

  it('asks again for the same words: no answer is kept to show again', async () => {
    fetchMock.mockResolvedValue(answer(200, FOUND))
    const { run } = setup()

    await run('Ερμού')
    await run('Ερμού')

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('an expired token signs the admin out', async () => {
    fetchMock.mockResolvedValue(answer(401, { statusCode: 401, message: 'Unauthorized' }))
    const { store, run } = setup()

    await expect(run('Ερμού')).rejects.toMatchObject({ statusCode: 401 })

    expect(store.getState().auth.accessToken).toBeNull()
  })

  it('a down address service is a failure, not an empty answer', async () => {
    fetchMock.mockResolvedValue(answer(503, { statusCode: 503, message: 'Address search is unavailable' }))
    const { store, run } = setup()

    await expect(run('Ερμού')).rejects.toBeDefined()

    expect(store.getState().auth.accessToken).toBe('admin-token-105')
  })
})
