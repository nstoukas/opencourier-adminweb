// Spec 0108's tests: only `fetch` is faked, and it answers the way the backend does (ResponseFormatMiddleware:
// `{ error: false, result }` on success, `{ error: true, result: [{ code, message, statusCode }] }` on a refusal).
// The store, the RTK Query endpoints, the hand edited SDK and its middleware are the real ones.

// JSDOM has neither `fetch` nor `Response`; the SDK needs both.
export class FakeResponse {
  status: number
  ok: boolean
  headers: { get: (name: string) => string | null }
  private readonly body_: string
  constructor(body: string | null = null, init: { status?: number } = {}) {
    this.body_ = body ?? ''
    this.status = init.status ?? 200
    this.ok = this.status >= 200 && this.status < 300
    this.headers = { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) }
  }
  json() {
    return Promise.resolve(JSON.parse(this.body_))
  }
  text() {
    return Promise.resolve(this.body_)
  }
  clone() {
    return new FakeResponse(this.body_, { status: this.status })
  }
}

export const ok = (result: unknown) => new FakeResponse(JSON.stringify({ error: false, result }))
export const noContent = () => new FakeResponse(null, { status: 204 })
export const refused = (status: number, code = 'ERROR', message = 'Forbidden resource') =>
  new FakeResponse(JSON.stringify({ error: true, result: [{ code, message, statusCode: status }] }), { status })
// A refusal in a shape the backend does not send, a proxy's for example.
export const unwrapped = (status: number) => new FakeResponse(JSON.stringify({ message: 'no' }), { status })

export type Sent = { method: string; path: string; search: string; body: unknown; token: string | null }

// Puts the fake in place for one test file. `answer` may return a promise the test settles later.
export function fakeServer() {
  const g = globalThis as unknown as { fetch?: unknown; Response?: unknown }
  const real = { fetch: g.fetch, Response: g.Response }
  const sent: Sent[] = []
  const server = {
    sent,
    answer: (_request: Sent): FakeResponse | Promise<FakeResponse> => ok([]),
    // "GET /api/admin/v1/…" of each request, in order.
    lines: () => sent.map((r) => `${r.method} ${r.path}`),
    count: (line: string) => server.lines().filter((each) => each === line).length,
  }
  beforeAll(() => {
    g.Response = FakeResponse
    g.fetch = (url: string, init: RequestInit = {}) => {
      const { pathname, search } = new URL(url, 'http://fake.test')
      const headers = (init.headers ?? {}) as Record<string, string>
      const request: Sent = {
        method: init.method ?? 'GET',
        path: pathname,
        search,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
        token: headers.Authorization?.replace('Bearer ', '') ?? null,
      }
      sent.push(request)
      return Promise.resolve(server.answer(request))
    }
  })
  beforeEach(() => {
    sent.length = 0
    server.answer = () => ok([])
    // makeStore keeps the token in localStorage (redux-persist): the last test's would come back.
    window.localStorage.clear()
  })
  afterAll(() => {
    g.fetch = real.fetch
    g.Response = real.Response
  })
  return server
}
