// Spec 0108 (AC-14, AC-18, AC-23, AC-24): what a refusal does to the session, and what the new calls send.
import { ok, noContent, refused, unwrapped, fakeServer, FakeResponse, type Sent } from '../test-utils/fakeServer'
import { makeStore } from '../redux/store'
import { setAccessToken } from '../modules/auth/slices/authSlice'
import { disconnectChatLive } from '../modules/chat/chatLive'
import { BackendAdminSdk } from '../backend-admin-sdk'
import { authApi } from './authApi'
import { configApi } from './configApi'
import { couriersApi } from './couriersApi'
import { api } from '.'
// Its endpoints are added to `api` when the file loads; it exports only their hooks.
import './dashboardLoginApi'

jest.mock('../modules/chat/chatLive', () => ({ disconnectChatLive: jest.fn() }))

const server = fakeServer()
beforeEach(() => jest.clearAllMocks())

const LOGINS = '/api/admin/v1/dashboard-logins'
const logins = (api as any).endpoints

function signedIn(token = 'token-1') {
  const store = makeStore()
  store.dispatch(setAccessToken(token))
  return store
}
type Store = ReturnType<typeof makeStore>
const tokenOf = (store: Store) => store.getState().auth.accessToken

const askLogins = (store: Store) =>
  store.dispatch(logins.getDashboardLogins.initiate(undefined, { forceRefetch: true }))
const changePassword = (store: Store) =>
  store.dispatch(authApi.endpoints.changeOwnPassword.initiate({ currentPassword: 'old-password', newPassword: 'new-password' }))
const newSession = (token: string) => ok({ id: 'me', role: ['DISPATCHER'], email: 'd@coop.gr', session: { accessToken: token } })

// An answer the test gives when it chooses.
function later() {
  let give: (response: FakeResponse) => void = () => {}
  const answer = new Promise<FakeResponse>((resolve) => (give = resolve))
  return { answer, give: (response: FakeResponse) => give(response) }
}
const sent = async (count: number) => {
  for (let tries = 0; server.sent.length < count && tries < 100; tries++) await new Promise((r) => setTimeout(r, 0))
  expect(server.sent).toHaveLength(count)
}

describe('a 403 stays a 403 and signs nobody out (AC-24)', () => {
  it.each([
    ['wrapped, as the backend sends it', () => refused(403), 'ERROR'],
    ['unwrapped', () => unwrapped(403), 'FORBIDDEN'],
  ])('%s', async (_name, answer, code) => {
    server.answer = answer
    const store = signedIn()

    const result: any = await askLogins(store)

    expect(result.error.statusCode).toBe(403)
    expect(result.error.code).toBe(code)
    expect(tokenOf(store)).toBe('token-1')
    expect(disconnectChatLive).not.toHaveBeenCalled()
  })

  it('also where the SDK reads the answer in onError', async () => {
    const sdk = new BackendAdminSdk({ basePath: '' })
    const { middleware } = (sdk as any).params
    const { onError } = middleware.find((each: any) => each.onError)

    await expect(onError({ response: unwrapped(403) })).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' })
  })

  it.each([
    ['wrapped', () => refused(401)],
    ['unwrapped', () => unwrapped(401)],
  ])('a 401 (%s) still signs out', async (_name, answer) => {
    server.answer = answer
    const store = signedIn()

    await askLogins(store)

    expect(tokenOf(store)).toBeNull()
    expect(disconnectChatLive).toHaveBeenCalled()
  })
})

describe('changing your own password keeps you signed in here (AC-18)', () => {
  it('sends both passwords with the old token and takes the answer’s token', async () => {
    server.answer = () => newSession('fresh-a')
    const store = signedIn('old-a')

    const result: any = await changePassword(store)

    expect(result.error).toBeUndefined()
    expect(server.sent).toEqual([
      {
        method: 'PUT',
        path: '/api/admin/v1/auth/password',
        search: '',
        body: { currentPassword: 'old-password', newPassword: 'new-password' },
        token: 'old-a',
      },
    ])
    expect(tokenOf(store)).toBe('fresh-a')
  })

  it.each(['before', 'after'])(
    'a 401 for a request sent with the old token, answered %s the swap, does not sign out',
    async (when) => {
      const old = `old-${when}`
      const fresh = `fresh-${when}`
      const question = later()
      const change = later()
      server.answer = (request) => (request.method === 'PUT' ? change.answer : question.answer)
      const store = signedIn(old)

      const asked = askLogins(store)
      await sent(1)
      const changing = changePassword(store)
      await sent(2)
      expect(server.sent.map((r) => r.token)).toEqual([old, old])

      if (when === 'before') {
        question.give(refused(401))
        expect(((await asked) as any).error).toBeDefined()
        expect(tokenOf(store)).toBe(old)
        change.give(newSession(fresh))
        await changing
      } else {
        change.give(newSession(fresh))
        await changing
        question.give(refused(401))
        expect(((await asked) as any).error).toBeDefined()
      }

      expect(tokenOf(store)).toBe(fresh)
      expect(disconnectChatLive).not.toHaveBeenCalled()
    },
  )

  it('a 401 for the new token signs out', async () => {
    server.answer = (request) => (request.method === 'PUT' ? newSession('fresh-c') : refused(401))
    const store = signedIn('old-c')
    await changePassword(store)

    await askLogins(store)

    expect(server.sent[1]?.token).toBe('fresh-c')
    expect(tokenOf(store)).toBeNull()
    expect(disconnectChatLive).toHaveBeenCalled()
  })

  it('after a refused change an ordinary 401 signs out again', async () => {
    server.answer = (request) =>
      request.method === 'PUT' ? refused(403, 'ACCOUNT_WRONG_CURRENT_PASSWORD', 'Wrong') : refused(401)
    const store = signedIn('old-d')
    const result: any = await changePassword(store)
    expect(result.error.statusCode).toBe(403)
    expect(tokenOf(store)).toBe('old-d')

    await askLogins(store)

    expect(tokenOf(store)).toBeNull()
    expect(disconnectChatLive).toHaveBeenCalled()
  })
})

describe('the new calls send what the API expects (AC-14, AC-18, AC-23)', () => {
  const endpoints = logins
  const create = { displayName: 'Nikos', email: 'n@coop.gr', password: 'password-1', role: 'DISPATCHER' as const }

  it.each<[string, () => any, Pick<Sent, 'method' | 'path' | 'body'>]>([
    ['the logins', () => endpoints.getDashboardLogins.initiate(), { method: 'GET', path: LOGINS, body: undefined }],
    [
      'a login’s changes',
      () => endpoints.getDashboardLoginChanges.initiate({ id: 'u1' }),
      { method: 'GET', path: `${LOGINS}/u1/changes`, body: undefined },
    ],
    ['create', () => endpoints.createDashboardLogin.initiate(create), { method: 'POST', path: LOGINS, body: create }],
    ['close', () => endpoints.closeDashboardLogin.initiate({ id: 'u1' }), { method: 'POST', path: `${LOGINS}/u1/close`, body: undefined }],
    [
      'reopen',
      () => endpoints.reopenDashboardLogin.initiate({ id: 'u1', password: 'password-2' }),
      { method: 'POST', path: `${LOGINS}/u1/reopen`, body: { password: 'password-2' } },
    ],
    [
      'change role',
      () => endpoints.changeDashboardLoginRole.initiate({ id: 'u1', role: 'ADMIN' }),
      { method: 'PUT', path: `${LOGINS}/u1/role`, body: { role: 'ADMIN' } },
    ],
    [
      'set password',
      () => endpoints.setDashboardLoginPassword.initiate({ id: 'u1', password: 'password-3' }),
      { method: 'PUT', path: `${LOGINS}/u1/password`, body: { password: 'password-3' } },
    ],
    [
      'the dispatch settings',
      () => configApi.endpoints.getDispatchSettings.initiate(),
      { method: 'GET', path: '/api/admin/v1/config/dispatch-settings', body: undefined },
    ],
    [
      'a rider’s status',
      () => couriersApi.endpoints.setCourierStatus.initiate({ id: 'r1', status: 'OFFLINE' }),
      { method: 'PUT', path: '/api/admin/v1/courier/r1/status', body: { status: 'OFFLINE' } },
    ],
  ])('%s', async (_name, call, expected) => {
    server.answer = (request) => (request.path.endsWith('/password') ? noContent() : ok({}))
    const store = signedIn('token-x')

    const result: any = await store.dispatch(call())

    expect(result.error).toBeUndefined()
    expect(server.sent).toHaveLength(1)
    expect(server.sent[0]).toMatchObject({ ...expected, token: 'token-x' })
  })

  it.each<[string, () => any]>([
    ['create', () => endpoints.createDashboardLogin.initiate(create)],
    ['close', () => endpoints.closeDashboardLogin.initiate({ id: 'u1' })],
    ['reopen', () => endpoints.reopenDashboardLogin.initiate({ id: 'u1', password: 'password-2' })],
    ['change role', () => endpoints.changeDashboardLoginRole.initiate({ id: 'u1', role: 'ADMIN' })],
    ['set password', () => endpoints.setDashboardLoginPassword.initiate({ id: 'u1', password: 'password-3' })],
  ])('after %s, taken or refused, the logins and their changes are asked for again', async (_name, write) => {
    let refuse = false
    server.answer = (request) =>
      request.method === 'GET' ? ok([]) : refuse ? refused(409, 'DASHBOARD_LOGIN_ALREADY_CLOSED', 'no') : ok({})
    const store = signedIn()
    // The page is open: both reads stay subscribed.
    await store.dispatch(endpoints.getDashboardLogins.initiate())
    await store.dispatch(endpoints.getDashboardLoginChanges.initiate({ id: 'u1' }))

    for (const round of [0, 1]) {
      const refusing = round === 1
      refuse = refusing
      const result: any = await store.dispatch(write())
      expect(Boolean(result.error)).toBe(refusing)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(server.count(`GET ${LOGINS}`)).toBe(round + 2)
      expect(server.count(`GET ${LOGINS}/u1/changes`)).toBe(round + 2)
    }
  })
})
