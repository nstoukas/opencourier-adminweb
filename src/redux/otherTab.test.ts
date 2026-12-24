// Spec 0108 (AC-18): every tab of a browser shares one saved token. A password change in one tab leaves the others signed in.
import { fakeServer, refused } from '../test-utils/fakeServer'
import { makeStore } from './store'
import { PERSIST_KEY } from './persistKey'
import { setAccessToken } from '../modules/auth/slices/authSlice'
import { disconnectChatLive } from '../modules/chat/chatLive'
import '../api/dashboardLoginApi'
import { api } from '../api'

jest.mock('../modules/chat/chatLive', () => ({ disconnectChatLive: jest.fn() }))

const server = fakeServer()
const KEY = `persist:${PERSIST_KEY}`

// Each store listens for `storage`; take the listeners off again so one test's tab does not hear the next one's.
let added: jest.SpyInstance
beforeEach(() => {
  jest.clearAllMocks()
  added = jest.spyOn(window, 'addEventListener')
})
afterEach(() => {
  for (const [type, listener] of added.mock.calls) window.removeEventListener(type, listener)
  added.mockRestore()
})

// A token as the backend makes them, as far as a tab reads it: whose (`sub`) and when (`iat`). `n` makes the base64 use
// the characters a token changes for an address.
const token = (sub: string, iat: number, mark = '') =>
  `head.${Buffer.from(JSON.stringify({ sub, iat, mark, n: '???>>>' })).toString('base64url')}.sign`

const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
const savedToken = (): string | null =>
  JSON.parse(JSON.parse(localStorage.getItem(KEY) ?? '{}').auth ?? '{}').accessToken ?? null
// What another tab does: it saves, and the browser tells this one.
const save = (saved: string) =>
  localStorage.setItem(KEY, JSON.stringify({ auth: JSON.stringify({ accessToken: saved }) }))
const hear = () => window.dispatchEvent(new Event('storage'))

// A tab that is signed in and has finished saving its token.
async function tab(mine: string | null) {
  const store = makeStore()
  await tick()
  if (mine) store.dispatch(setAccessToken(mine))
  await tick()
  expect(savedToken()).toBe(mine)
  return store
}
type Store = Awaited<ReturnType<typeof tab>>
const tokenOf = (store: Store) => store.getState().auth.accessToken
const ask = async (store: Store) => {
  const result: any = await store.dispatch(
    (api as any).endpoints.getDashboardLogins.initiate(undefined, { forceRefetch: true }),
  )
  await tick()
  return result
}

describe('another tab changed the password (AC-18)', () => {
  it.each([
    ['made later', 200],
    ['made in the same second', 100],
  ])('takes over the new token, %s, and asks with it', async (_name, iat) => {
    const [mine, theirs] = [token('me', 100), token('me', iat, 'new')]
    expect(theirs.split('.')[1]).toMatch(/[-_]/)
    const store = await tab(mine)

    save(theirs)
    hear()
    await ask(store)

    expect(tokenOf(store)).toBe(theirs)
    expect(server.sent.map((r) => r.token)).toEqual([theirs])
    expect(savedToken()).toBe(theirs)
  })

  it('a 401 for the old token before the event neither signs out nor overwrites the saved token', async () => {
    const [mine, theirs] = [token('early', 100), token('early', 200)]
    const store = await tab(mine)
    server.answer = () => refused(401)
    save(theirs)

    const result = await ask(store)

    expect(result.error).toBeDefined()
    expect(tokenOf(store)).toBe(mine)
    expect(savedToken()).toBe(theirs)
    expect(disconnectChatLive).not.toHaveBeenCalled()

    hear()
    expect(tokenOf(store)).toBe(theirs)
  })

  // The second case: by the time the old answer lands, somebody else has signed in in a third tab.
  it.each([
    ['', null],
    [', also after somebody else has signed in since', token('somebody', 300)],
  ])('a 401 for the old token after the event does neither%s', async (_name, third) => {
    const sub = third ? 'late-2' : 'late-1'
    const [mine, theirs] = [token(sub, 100), token(sub, 200)]
    const store = await tab(mine)
    let answer: () => void = () => {}
    server.answer = () => new Promise((resolve) => (answer = () => resolve(refused(401))))

    const asked = ask(store)
    await tick()
    expect(server.sent.map((r) => r.token)).toEqual([mine])
    save(theirs)
    hear()
    await tick()
    if (third) save(third)
    answer()
    await asked

    expect(tokenOf(store)).toBe(theirs)
    expect(savedToken()).toBe(third ?? theirs)
    expect(disconnectChatLive).not.toHaveBeenCalled()
  })

  it('a 401 for the new token signs out', async () => {
    const [mine, theirs] = [token('gone', 100), token('gone', 200)]
    const store = await tab(mine)
    save(theirs)
    hear()
    server.answer = () => refused(401)

    await ask(store)

    expect(tokenOf(store)).toBeNull()
    expect(disconnectChatLive).toHaveBeenCalled()
  })
})

describe('what is never taken over (AC-18)', () => {
  it.each<[string, string, () => void]>([
    ["another person's", 'a', () => save(token('not-a', 200))],
    ['an older one', 'b', () => save(token('b', 50))],
    ['a broken one', 'c', () => save('not-a-token')],
    ['broken JSON', 'd', () => localStorage.setItem(KEY, '{')],
    ['a missing one', 'e', () => localStorage.removeItem(KEY)],
  ])('%s: the tab keeps its own, and a 401 then signs out', async (_name, sub, change) => {
    const mine = token(sub, 100)
    const store = await tab(mine)
    change()

    hear()
    expect(tokenOf(store)).toBe(mine)

    server.answer = () => refused(401)
    await ask(store)
    expect(server.sent[0]?.token).toBe(mine)
    expect(tokenOf(store)).toBeNull()
    expect(disconnectChatLive).toHaveBeenCalled()
  })

  it('with no newer token saved a 401 signs out', async () => {
    const store = await tab(token('alone', 100))
    hear()
    server.answer = () => refused(401)

    await ask(store)

    expect(tokenOf(store)).toBeNull()
  })

  it('a tab that is signed out stays signed out', async () => {
    const store = await tab(null)
    save(token('me', 200))

    hear()

    expect(tokenOf(store)).toBeNull()
  })
})
