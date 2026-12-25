import { BackendAdminSdk } from './backend-admin-sdk'
import { ApiError } from './errors'
import { FakeResponse, noContent, ok, refused } from '../../test-utils/fakeServer'
import { errorCode, httpStatus } from '../../api/utils/errorCode'
import { createI18n } from '../../i18n/createI18n'
import { serverErrorText } from '../../i18n/serverText'

describe('BackendAdminSdk error conversion (spec 0043, AC-6)', () => {
  const sdk = new BackendAdminSdk({ accessToken: 'test-token' })

  it('converts 409 BOX_OVER_CAPACITY body with heldUnits and deliveryUnits to ApiError with both numbers', () => {
    const errorBody = {
      code: 'BOX_OVER_CAPACITY',
      message: 'Assignment would exceed courier box capacity',
      statusCode: 409,
      heldUnits: 50,
      deliveryUnits: 60,
    }

    const converted = (sdk as any).convertApiError(errorBody)

    expect(converted).toBeInstanceOf(ApiError)
    const apiError = converted as ApiError
    expect(apiError.code).toBe('BOX_OVER_CAPACITY')
    expect(apiError.statusCode).toBe(409)
    expect(apiError.heldUnits).toBe(50)
    expect(apiError.deliveryUnits).toBe(60)
  })

  it('leaves heldUnits and deliveryUnits undefined when error does not have them or they are not numbers', () => {
    const regularError = {
      code: 'BAD_REQUEST',
      message: 'Invalid request',
      statusCode: 400,
    }

    const converted400 = (sdk as any).convertApiError(regularError) as ApiError
    expect(converted400).toBeInstanceOf(ApiError)
    expect(converted400.heldUnits).toBeUndefined()
    expect(converted400.deliveryUnits).toBeUndefined()

    const nonNumberUnitsError = {
      code: 'BOX_OVER_CAPACITY',
      message: 'Malformed numbers',
      statusCode: 409,
      heldUnits: '50',
      deliveryUnits: null,
    }

    const convertedMalformed = (sdk as any).convertApiError(nonNumberUnitsError) as ApiError
    expect(convertedMalformed).toBeInstanceOf(ApiError)
    expect(convertedMalformed.heldUnits).toBeUndefined()
    expect(convertedMalformed.deliveryUnits).toBeUndefined()
  })

  it('converts 409 FINISH_ALREADY_MOVED body with riderSetOffline boolean to ApiError keeping riderSetOffline (spec 0055, AC-7)', () => {
    const offlineTrueBody = {
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
      riderSetOffline: true,
    }

    const convertedTrue = (sdk as any).convertApiError(offlineTrueBody) as ApiError
    expect(convertedTrue).toBeInstanceOf(ApiError)
    expect(convertedTrue.code).toBe('FINISH_ALREADY_MOVED')
    expect(convertedTrue.statusCode).toBe(409)
    expect(convertedTrue.riderSetOffline).toBe(true)

    const offlineFalseBody = {
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
      riderSetOffline: false,
    }

    const convertedFalse = (sdk as any).convertApiError(offlineFalseBody) as ApiError
    expect(convertedFalse).toBeInstanceOf(ApiError)
    expect(convertedFalse.riderSetOffline).toBe(false)
  })

  it('leaves riderSetOffline undefined when absent or not a boolean (spec 0055, AC-7)', () => {
    const absentBody = {
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
    }
    const convertedAbsent = (sdk as any).convertApiError(absentBody) as ApiError
    expect(convertedAbsent).toBeInstanceOf(ApiError)
    expect(convertedAbsent.riderSetOffline).toBeUndefined()

    const malformedBody = {
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
      riderSetOffline: 'true',
    }
    const convertedMalformed = (sdk as any).convertApiError(malformedBody) as ApiError
    expect(convertedMalformed).toBeInstanceOf(ApiError)
    expect(convertedMalformed.riderSetOffline).toBeUndefined()
  })
})

// Row 407: something in front of the backend (nginx) can answer with its own page. That is a failure, never an empty success.
describe('BackendAdminSdk answers that are not JSON (row 407)', () => {
  // jsdom has no Response, and the SDK makes one for a non JSON success.
  const globals = globalThis as unknown as { Response?: unknown }
  const originalResponse = globals.Response
  beforeAll(() => {
    globals.Response = FakeResponse
  })
  afterAll(() => {
    globals.Response = originalResponse
  })

  // An answer of any content type; null = the header is missing.
  function answerOf(status: number, contentType: string | null, text: string) {
    const response = {
      status,
      ok: status >= 200 && status < 300,
      headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null) },
      json: () => Promise.resolve(text).then((body) => JSON.parse(body)),
      text: () => Promise.resolve(text),
      blob: () => Promise.resolve(new Blob([text], { type: contentType ?? '' })),
      clone: () => response,
    }
    return response
  }
  const sdkAnswering = (response: unknown) =>
    new BackendAdminSdk({
      basePath: 'http://api.test',
      accessToken: () => 'token',
      fetchApi: jest.fn().mockResolvedValue(response),
    })
  // What the call threw; a call that succeeded fails the test, showing what it gave.
  const thrownBy = (call: Promise<unknown>) =>
    call.then(
      (value) => {
        throw new Error(`the call succeeded with ${JSON.stringify(value)}`)
      },
      (error: unknown) => error
    )

  const PAGE = '<html><body><h1>nginx</h1></body></html>'

  it.each([
    [502, 'text/html'],
    [503, 'text/html; charset=utf-8'],
    [504, 'text/html'],
    [502, 'text/plain'],
    [502, null],
    [503, null],
    [504, null],
  ])('a %s of type %s rejects, and its status can be read', async (status, contentType) => {
    const error = await thrownBy(sdkAnswering(answerOf(status, contentType, PAGE)).dataRequests().erase('dr-1'))
    expect(httpStatus(error)).toBe(status)
    expect(errorCode(error)).toBeUndefined()
  })

  it.each([
    ['text/html', PAGE],
    [null, ''],
  ])('a file download answered 502 of type %s rejects with its status', async (contentType, text) => {
    const error = await thrownBy(sdkAnswering(answerOf(502, contentType, text)).dataRequests().copy('dr-1', 'pdf', 'el'))
    expect(httpStatus(error)).toBe(502)
  })

  // Row 408: the backend answers with nothing, JSON or a file. Any other words are another server's page, so the act
  // may never have happened.
  const STRANGE: [number, string | null, string][] = [
    [200, 'text/html', PAGE],
    [200, 'text/html; charset=utf-8', 'OK'],
    [201, 'text/plain', 'OK'],
    [200, null, 'OK'],
    [200, null, PAGE],
  ]
  const CALLS: [string, (sdk: BackendAdminSdk) => Promise<unknown>][] = [
    ['a call that gives something back', (sdk) => sdk.dataRequests().erase('dr-1')],
    ['a call that gives nothing back', (sdk) => sdk.addressNotes().remove('note-1')],
  ]

  describe.each(CALLS)('%s (row 408)', (_label, call) => {
    it.each(STRANGE)('a %s of type %s with words in it (%j) rejects, with no English for the reader', async (status, type, text) => {
      const error = await thrownBy(call(sdkAnswering(answerOf(status, type, text))))

      expect(error).toBeInstanceOf(Error)
      expect(errorCode(error)).toBeUndefined()
      // So a page shows its own words, in the reader's language.
      expect(serverErrorText(createI18n('el'), error)).toBeUndefined()
      expect(serverErrorText(createI18n('en'), error)).toBeUndefined()
    })
  })

  const EMPTY: [string | null, string][] = [
    [null, ''],
    [null, ' \n'],
    ['text/plain', ''],
    ['text/html', '\r\n '],
  ]
  it.each(EMPTY)('a 200 of type %s with nothing in it (%j) is still an empty success', async (type, text) => {
    await expect(sdkAnswering(answerOf(200, type, text)).dataRequests().erase('dr-1')).resolves.toEqual({})
    await expect(sdkAnswering(answerOf(200, type, text)).addressNotes().remove('note-1')).resolves.toBeUndefined()
  })

  it('an act with nothing to give back: a 204 still succeeds, a 502 page rejects', async () => {
    await expect(sdkAnswering(noContent()).addressNotes().remove('note-1')).resolves.toBeUndefined()
    const error = await thrownBy(sdkAnswering(answerOf(502, 'text/html', PAGE)).addressNotes().remove('note-1'))
    expect(httpStatus(error)).toBe(502)
  })

  it.each(['application/pdf', 'application/octet-stream', 'text/csv; charset=utf-8'])('a file of type %s still arrives as it was sent', async (type) => {
    const file = await sdkAnswering(answerOf(200, type, '%PDF-1.4 copy')).dataRequests().copy('dr-1', 'pdf', 'el')
    expect(file.type).toBe(type)
    expect(file.size).toBe('%PDF-1.4 copy'.length)
  })

  it('a JSON success is still unwrapped', async () => {
    await expect(sdkAnswering(ok({ erased: 4, waiting: 1 })).dataRequests().erase('dr-1')).resolves.toEqual({
      erased: 4,
      waiting: 1,
    })
  })

  it.each([409, 503])('a JSON %s still carries the code the backend gave it', async (status) => {
    const error = await thrownBy(sdkAnswering(refused(status, 'DATA_REQUEST_CLOSED', 'Closed.')).dataRequests().erase('dr-1'))
    expect(error).toBeInstanceOf(ApiError)
    expect(errorCode(error)).toBe('DATA_REQUEST_CLOSED')
    expect(httpStatus(error)).toBe(status)
  })
})
