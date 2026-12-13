import React from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import { prepareAdminSdk } from '../api'
import { Configuration } from '@/backend-admin-sdk/src/runtime'
import { AdminLabelsApi } from '@/backend-admin-sdk/src/apis/AdminLabelsApi'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { useAdminLabels } from './useAdminLabels'

// Row 255 (Done when: "people named"): the admins behind the user ids a record keeps are asked of the backend
// once per set of ids, and a caller keeps its own fallback while it loads or for an id the backend does not name.
// The hook runs on the real store and the real RTK slice; only the SDK under it is replaced.
jest.mock('../api', () => {
  const actual = jest.requireActual('../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

describe('useAdminLabels (row 255)', () => {
  const getAdminLabels = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ adminLabels: () => ({ getAdminLabels }) })
    getAdminLabels.mockResolvedValue([
      { id: 'adm-1', label: 'dispatch@coop.gr' },
      { id: 'adm-2', label: 'maria' },
    ])
  })

  function renderWithStore<T>(hook: (ids: (string | null | undefined)[]) => T, initialIds: (string | null | undefined)[]) {
    const store = makeStore()
    const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>
    return renderHook(({ ids }) => hook(ids), { wrapper, initialProps: { ids: initialIds } })
  }

  it('answers each known id with its label, and null for an id the backend left out', async () => {
    const { result } = renderWithStore(useAdminLabels, ['adm-1', 'adm-2', 'rider-9'])
    await waitFor(() => expect(result.current('adm-1')).toBe('dispatch@coop.gr'))
    expect(result.current('adm-2')).toBe('maria')
    expect(result.current('rider-9')).toBeNull()
  })

  it('answers null while the labels load, so the caller shows its fallback', () => {
    getAdminLabels.mockReturnValue(new Promise(() => undefined))
    const { result } = renderWithStore(useAdminLabels, ['adm-1'])
    expect(result.current('adm-1')).toBeNull()
  })

  it('answers null for an empty, null or undefined id', async () => {
    const { result } = renderWithStore(useAdminLabels, ['adm-1'])
    await waitFor(() => expect(result.current('adm-1')).toBe('dispatch@coop.gr'))
    expect(result.current('')).toBeNull()
    expect(result.current(null)).toBeNull()
    expect(result.current(undefined)).toBeNull()
  })

  it('asks once for each id, sorted, dropping blanks and nulls', async () => {
    const { result } = renderWithStore(useAdminLabels, ['adm-2', null, 'adm-1', '', 'adm-2', undefined])
    await waitFor(() => expect(result.current('adm-1')).toBe('dispatch@coop.gr'))
    expect(getAdminLabels).toHaveBeenCalledTimes(1)
    expect(getAdminLabels).toHaveBeenCalledWith(['adm-1', 'adm-2'])
  })

  it('the same ids in another order share one request', async () => {
    const { result, rerender } = renderWithStore(useAdminLabels, ['adm-1', 'adm-2'])
    await waitFor(() => expect(result.current('adm-1')).toBe('dispatch@coop.gr'))
    rerender({ ids: ['adm-2', 'adm-1'] })
    await waitFor(() => expect(result.current('adm-2')).toBe('maria'))
    expect(getAdminLabels).toHaveBeenCalledTimes(1)
  })

  it('sends no request when there is no id to ask about', async () => {
    const { result } = renderWithStore(useAdminLabels, [null, '', undefined])
    // Give RTK Query a turn to send anything it would send.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(getAdminLabels).not.toHaveBeenCalled()
    expect(result.current('adm-1')).toBeNull()
  })

  it('a failed lookup leaves every id unnamed (the caller falls back), without throwing', async () => {
    getAdminLabels.mockRejectedValue(new Error('404'))
    const { result } = renderWithStore(useAdminLabels, ['adm-1'])
    await waitFor(() => expect(getAdminLabels).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(result.current('adm-1')).toBeNull()
  })
})

// The hand edited SDK reaches the backend's route: GET /api/admin/v1/users/admin-labels?ids=a,b with the bearer.
describe('AdminLabelsApi (row 255, hand edited SDK)', () => {
  function jsonResponse(body: unknown): Response {
    return {
      status: 200,
      headers: { get: (h: string) => (h.toLowerCase() === 'content-type' ? 'application/json' : null) },
      json: () => Promise.resolve(body),
      text: () => Promise.resolve(JSON.stringify(body)),
      clone() {
        return this
      },
    } as unknown as Response
  }

  it('asks the admin-labels route with the ids comma separated and the bearer token', async () => {
    const fetchApi = jest.fn().mockResolvedValue(jsonResponse([{ id: 'adm-1', label: 'dispatch@coop.gr' }]))
    const api = new AdminLabelsApi(
      new Configuration({ fetchApi, basePath: 'http://localhost:3000', accessToken: () => Promise.resolve('tok') }),
    )
    const answer = await api.getAdminLabels(['adm-1', 'adm-2'])
    expect(answer).toEqual([{ id: 'adm-1', label: 'dispatch@coop.gr' }])
    const [url, init] = fetchApi.mock.calls[0]
    const parsed = new URL(url)
    expect(parsed.pathname).toBe('/api/admin/v1/users/admin-labels')
    expect(parsed.searchParams.getAll('ids')).toEqual(['adm-1,adm-2'])
    expect(init.method).toBe('GET')
    expect(init.headers.Authorization).toBe('Bearer tok')
  })

  it('is reachable from the SDK as sdk.adminLabels()', () => {
    const sdk = new BackendAdminSdk({ basePath: 'http://localhost:3000', accessToken: () => 'tok' })
    expect(sdk.adminLabels()).toBeInstanceOf(AdminLabelsApi)
  })
})
