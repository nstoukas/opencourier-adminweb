// Row 407: when nginx, in front of the backend, answers with its own error page, an act must end in an error and never
// in data. Real store, real endpoints, real prepareAdminSdk and SDK; only `fetch` is replaced.
import { FakeResponse, fakeServer, ok, refused } from '../test-utils/fakeServer'
import { makeStore } from '../redux/store'
import { setAccessToken } from '../modules/auth/slices/authSlice'
import { errorCode, httpStatus } from './utils/errorCode'
import { api } from '.'
// Their endpoints are added to `api` when the files load; they export only their hooks.
import './dataRequestApi'
import './privacyNoticeApi'

const server = fakeServer()
const endpoints = (api as any).endpoints

// A proxy's own page: FakeResponse always says JSON, so this one says what it is given (null = no header).
class ProxyPage extends FakeResponse {
  constructor(status: number, private readonly type: string | null) {
    super('<html><body><h1>nginx</h1></body></html>', { status })
    this.headers = { get: (name: string) => (name.toLowerCase() === 'content-type' ? type : null) }
  }
  clone() {
    return new ProxyPage(this.status, this.type)
  }
}

const REQUESTS = '/api/admin/v1/data-requests/dr-1'
const NOTICES = '/api/admin/v1/privacy-notices/CUSTOMER'
const ACTS: [string, string, unknown, string][] = [
  ['erasing a person', 'eraseDataRequest', { id: 'dr-1' }, `POST ${REQUESTS}/erase`],
  ['closing a request', 'closeDataRequest', { id: 'dr-1', outcome: 'DONE', refusalReason: null }, `POST ${REQUESTS}/close`],
  ['confirming identity', 'confirmDataRequestIdentity', { id: 'dr-1' }, `POST ${REQUESTS}/confirm-identity`],
  [
    'approving a notice',
    'approveNotice',
    { audience: 'CUSTOMER', input: { draftId: 'd-1', updatedAt: '2026-12-01T08:00:00.000Z', showAgain: true } },
    `POST ${NOTICES}/approve`,
  ],
  [
    'saving a notice',
    'saveNoticeDraft',
    { audience: 'CUSTOMER', input: { contentEl: 'Κείμενο', contentEn: 'Text' } },
    `PUT ${NOTICES}/draft`,
  ],
]
const PAGES: [number, string | null][] = [
  [502, 'text/html'],
  [503, 'text/html'],
  [504, 'text/html'],
  [502, null],
]

const act = (endpoint: string, input: unknown) => {
  const store = makeStore()
  store.dispatch(setAccessToken('token-1'))
  return store.dispatch(endpoints[endpoint].initiate(input)) as Promise<{ data?: unknown; error?: unknown }>
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined))
afterEach(() => jest.restoreAllMocks())

describe.each(ACTS)('%s (row 407)', (_name, endpoint, input, line) => {
  it.each(PAGES)('a %s page of type %s ends in an error with that status, not data', async (status, type) => {
    server.answer = () => new ProxyPage(status, type)
    const result = await act(endpoint, input)
    expect(server.lines()).toEqual([line])
    expect(result.data).toBeUndefined()
    expect(httpStatus(result.error)).toBe(status)
  })

  it('a real answer is still data, and a refusal still has its code', async () => {
    server.answer = () => ok({ id: 'x-1' })
    expect((await act(endpoint, input)).data).toEqual({ id: 'x-1' })

    server.answer = () => refused(409, 'SOME_REFUSAL')
    const refusedResult = await act(endpoint, input)
    expect(refusedResult.data).toBeUndefined()
    expect(errorCode(refusedResult.error)).toBe('SOME_REFUSAL')
  })
})
