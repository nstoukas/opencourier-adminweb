import { AdminHistoryApi } from './AdminHistoryApi'
import { Configuration } from '../runtime'
import { BackendAdminSdk } from '../backend-admin-sdk'

// Spec 0107 (API surface): the hand edited client of the History page, checked at the HTTP edge.
function jsonResponse(body: unknown, status = 200): Response {
  const made = {
    status,
    ok: status < 300,
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(body),
    clone: () => made,
  }
  return made as unknown as Response
}

const mockFetch = jest.fn()
let api: AdminHistoryApi
beforeEach(() => {
  mockFetch.mockReset()
  api = new AdminHistoryApi(
    new Configuration({ fetchApi: mockFetch, basePath: 'http://server.test', accessToken: () => Promise.resolve('test-token') })
  )
})
const asked = () => {
  expect(mockFetch).toHaveBeenCalledTimes(1)
  const [url, init] = mockFetch.mock.calls[0]
  return { url: new URL(url), init: init as RequestInit & { headers: Record<string, string> } }
}

const event = {
  id: 'ev-1',
  type: 'CANCELED',
  actor: 'ADMIN',
  eventSource: 'OPENCOURIER',
  oldStatus: 'DISPATCHED',
  newStatus: 'CANCELED',
  transitionSuccessful: true,
  message: 'English',
  messageCode: 'CANCELED_BY_ADMIN',
  messageParams: { cancelledBy: 'COOP' },
  createdAt: '2026-12-23T10:05:00.123Z',
  occurredAt: '2026-12-23T10:04:00.000Z',
  courierId: null,
  adminLabel: 'Maria (maria@coop.test)',
  deliveryId: 'del-1',
  orderReference: 'ORD-77',
  partnerId: 'part-1',
  pickupBusinessName: 'Souvlaki Bar',
}

describe('getHistory', () => {
  it('GETs /delivery-events with the token and every filter that is set', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ events: [], nextCursor: null }))
    const request = { adminUserId: 'adm/1', from: '2026-12-01', to: '2026-12-24', cursor: '2026-12-23T10:05:00.123Z_ev+1' }
    await api.getHistory(request)
    const { url, init } = asked()
    expect(url.pathname).toBe('/api/admin/v1/delivery-events')
    expect(Object.fromEntries(url.searchParams)).toEqual(request)
    expect(init.method).toBe('GET')
    expect(init.headers['Authorization']).toBe('Bearer test-token')
  })

  it('sends no empty filter', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ events: [], nextCursor: null }))
    await api.getHistory({ adminUserId: '', from: undefined, to: '', cursor: undefined })
    expect(asked().url.search).toBe('')
  })

  it('reads each event with its delivery, its dates as dates and its cursor untouched', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ events: [event], nextCursor: '2026-12-23T10:05:00.123Z_ev-1' }))
    const page = await api.getHistory({})
    expect(page.nextCursor).toBe('2026-12-23T10:05:00.123Z_ev-1')
    expect(page.events).toEqual([
      { ...event, createdAt: new Date('2026-12-23T10:05:00.123Z'), occurredAt: new Date('2026-12-23T10:04:00.000Z') },
    ])
  })

  it.each([
    ['null', { adminLabel: null, orderReference: null, partnerId: null }],
    ['missing', { adminLabel: undefined, orderReference: undefined, partnerId: undefined }],
  ])('reads %s names, references and cursor as null', async (_, over) => {
    mockFetch.mockResolvedValue(jsonResponse({ events: [{ ...event, ...over }] }))
    const page = await api.getHistory({})
    expect(page.nextCursor).toBeNull()
    expect(page.events[0]).toMatchObject({ adminLabel: null, orderReference: null, partnerId: null })
  })

  it('hands on no total, even if the server sent one (AC-11)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ events: [], nextCursor: null, total: 9, count: 9 }))
    expect(Object.keys(await api.getHistory({})).sort()).toEqual(['events', 'nextCursor'])
  })

  it('throws on a refusal', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ message: 'Bad day' }, 400))
    await expect(api.getHistory({ from: 'x' })).rejects.toBeDefined()
  })
})

describe('getAdmins', () => {
  it('GETs /users/admins with the token and gives the list as sent', async () => {
    const admins = [{ id: 'b', label: 'Άννα' }, { id: 'a', label: 'maria' }]
    mockFetch.mockResolvedValue(jsonResponse(admins))
    expect(await api.getAdmins()).toEqual(admins)
    const { url, init } = asked()
    expect(url.pathname + url.search).toBe('/api/admin/v1/users/admins')
    expect(init.method).toBe('GET')
    expect(init.headers['Authorization']).toBe('Bearer test-token')
  })
})

it('the SDK hands it out as adminHistory()', () => {
  expect(new BackendAdminSdk({ accessToken: 'test-token' }).adminHistory()).toBeInstanceOf(AdminHistoryApi)
})
