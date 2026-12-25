import { PartnerChargeApi } from './PartnerChargeApi'
import { Configuration } from '../runtime'
import { BackendAdminSdk } from '../backend-admin-sdk'
import { ApiError } from '../errors'
import { alreadyBilledIds, waivedIds } from '@/api/partnerChargeApi'
import { FakeResponse } from '../../../test-utils/fakeServer'
import type {
  PartnerChargeMonthDto,
  PartnerChargePartnerMonthDto,
  PartnerBillDto,
  PartnerBillStatementDto,
  PartnerBillCreateInput,
} from './PartnerChargeApi'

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

describe('PartnerChargeApi (spec 0036, AC-1 to AC-9)', () => {
  const mockFetch = jest.fn()
  let api: PartnerChargeApi
  let sdk: BackendAdminSdk

  beforeEach(() => {
    jest.clearAllMocks()
    const config = new Configuration({
      fetchApi: mockFetch,
      basePath: 'http://localhost:3000',
      accessToken: () => Promise.resolve('test-admin-token'),
    })
    api = new PartnerChargeApi(config)
    sdk = new BackendAdminSdk(config)
  })

  it('registered on BackendAdminSdk via sdk.partnerCharges()', () => {
    expect(sdk.partnerCharges()).toBeInstanceOf(PartnerChargeApi)
  })

  describe('month', () => {
    it('GETs /api/admin/v1/partner-charges/months/<month> without query when partnerId is omitted', async () => {
      const mockResult: PartnerChargeMonthDto = {
        month: '2026-11',
        restaurants: [],
        charges: [],
        earlierUnbilled: [],
      }
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResult))

      const result = await api.month('2026-11')

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, requestInit] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-charges/months/2026-11')
      expect(requestInit.method).toBe('GET')
      expect(requestInit.headers['Authorization']).toBe('Bearer test-admin-token')
      expect(result).toEqual(mockResult)
    })

    it('GETs /api/admin/v1/partner-charges/months/<month>?partnerId=<id> when partnerId is passed', async () => {
      mockFetch.mockResolvedValueOnce(createMockResponse({ month: '2026-11', restaurants: [], charges: [], earlierUnbilled: [] }))

      await api.month('2026-11', 'partner-123')

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-charges/months/2026-11?partnerId=partner-123')
    })
  })

  describe('partnerMonth', () => {
    it('GETs /api/admin/v1/partner-charges/months/<month>/partners/<partnerId>', async () => {
      const mockResult: PartnerChargePartnerMonthDto = {
        partner: { id: 'p-1', name: 'Nosh' },
        month: '2026-11',
        charges: [],
        bills: [],
        totals: [],
      }
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResult))

      const result = await api.partnerMonth('2026-11', 'p-1')

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, requestInit] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-charges/months/2026-11/partners/p-1')
      expect(requestInit.method).toBe('GET')
      expect(result).toEqual(mockResult)
    })
  })

  describe('createBill', () => {
    it('POSTs /api/admin/v1/partner-bills with body', async () => {
      const input: PartnerBillCreateInput = {
        partnerId: 'p-1',
        month: '2026-11',
        chargeIds: ['c-1', 'c-2'],
        reference: 'INV-42',
      }
      const mockResult: PartnerBillDto = {
        id: 'bill-1',
        month: '2026-11',
        reference: 'INV-42',
        createdAt: '2026-11-18T10:00:00Z',
        billedByLabel: 'admin@coop.gr',
        lineCount: 2,
        totals: [{ currencyCode: 'EUR', amount: 1500 }],
        undoneAt: null,
        undoneByLabel: null,
        undoReason: null,
        chargeIds: ['c-1', 'c-2'],
      }
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResult))

      const result = await api.createBill(input)

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, requestInit] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-bills')
      expect(requestInit.method).toBe('POST')
      expect(requestInit.headers['Content-Type']).toBe('application/json')
      expect(requestInit.body).toBe(JSON.stringify(input))
      expect(result).toEqual(mockResult)
    })
  })

  describe('undoBill', () => {
    it('POSTs /api/admin/v1/partner-bills/<id>/undo with reason', async () => {
      const mockResult: PartnerBillDto = {
        id: 'bill-1',
        month: '2026-11',
        reference: 'INV-42',
        createdAt: '2026-11-18T10:00:00Z',
        billedByLabel: 'admin@coop.gr',
        lineCount: 2,
        totals: [{ currencyCode: 'EUR', amount: 1500 }],
        undoneAt: '2026-11-18T11:00:00Z',
        undoneByLabel: 'admin@coop.gr',
        undoReason: 'Wrong lines invoiced',
        chargeIds: ['c-1', 'c-2'],
      }
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResult))

      const result = await api.undoBill('bill-1', 'Wrong lines invoiced')

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, requestInit] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-bills/bill-1/undo')
      expect(requestInit.method).toBe('POST')
      expect(requestInit.body).toBe(JSON.stringify({ reason: 'Wrong lines invoiced' }))
      expect(result).toEqual(mockResult)
    })
  })

  describe('statement', () => {
    it('GETs /api/admin/v1/partner-bills/<id>/statement', async () => {
      const mockResult: PartnerBillStatementDto = {
        partner: { name: 'Nosh', pickupAddress: 'Iasonos 42, Volos' },
        month: '2026-11',
        bill: {
          id: 'bill-1',
          month: '2026-11',
          reference: 'INV-42',
          createdAt: '2026-11-18T10:00:00Z',
          billedByLabel: 'admin@coop.gr',
          lineCount: 1,
          totals: [{ currencyCode: 'EUR', amount: 500 }],
          undoneAt: null,
          undoneByLabel: null,
          undoReason: null,
          chargeIds: ['c-1'],
        },
        lines: [],
        totals: [{ currencyCode: 'EUR', amount: 500 }],
      }
      mockFetch.mockResolvedValueOnce(createMockResponse(mockResult))

      const result = await api.statement('bill-1')

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, requestInit] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-bills/bill-1/statement')
      expect(requestInit.method).toBe('GET')
      expect(result).toEqual(mockResult)
    })
  })

  describe('SDK error conversion (spec 0036, AC-6)', () => {
    it('converts 409 with alreadyBilled to ApiError keeping alreadyBilled array', () => {
      const backendError = {
        code: 'PARTNER_CHARGES_ALREADY_BILLED',
        message: 'Some charges are already billed',
        statusCode: 409,
        alreadyBilled: ['c1', 'c2'],
      }

      // Access private convertApiError
      const converted = (sdk as any).convertApiError(backendError)

      expect(converted).toBeInstanceOf(ApiError)
      expect(converted.code).toBe('PARTNER_CHARGES_ALREADY_BILLED')
      expect(converted.statusCode).toBe(409)
      expect(converted.alreadyBilled).toEqual(['c1', 'c2'])
    })

    it('converts other errors without alreadyBilled', () => {
      const badRequest = {
        code: 'BAD_REQUEST',
        message: 'Invalid parameter',
        statusCode: 400,
      }
      const converted400 = (sdk as any).convertApiError(badRequest)
      expect(converted400).toBeInstanceOf(ApiError)
      expect(converted400.statusCode).toBe(400)
      expect(converted400.alreadyBilled).toBeUndefined()

      const error409WithoutArray = {
        code: 'CONFLICT',
        message: 'Conflict occurred',
        statusCode: 409,
        alreadyBilled: 'not-an-array',
      }
      const converted409 = (sdk as any).convertApiError(error409WithoutArray)
      expect(converted409.alreadyBilled).toBeUndefined()
    })
  })

  describe('alreadyBilledIds helper in partnerChargeApi (AC-6)', () => {
    it('extracts string IDs from a 409 error with alreadyBilled array', () => {
      const err = {
        statusCode: 409,
        alreadyBilled: ['c1', 'c2', 123], // filters non-strings
      }
      expect(alreadyBilledIds(err)).toEqual(['c1', 'c2'])
    })

    it('returns empty array [] for a 409 error without alreadyBilled array', () => {
      const err = { statusCode: 409 }
      expect(alreadyBilledIds(err)).toEqual([])
    })

    it('returns null for non-409 errors', () => {
      expect(alreadyBilledIds({ statusCode: 400 })).toBeNull()
      expect(alreadyBilledIds({ statusCode: 500 })).toBeNull()
      expect(alreadyBilledIds(null)).toBeNull()
      expect(alreadyBilledIds(undefined)).toBeNull()
    })
  })

  describe('Spec 0110: cancellation correction, waive, put back, and 409 CHARGES_WAIVED conversion', () => {
    const globals = globalThis as unknown as { Response?: unknown }
    const originalResponse = globals.Response
    beforeAll(() => {
      // BackendAdminSdk's middleware constructs a Response on JSON success; jsdom lacks global Response.
      globals.Response = FakeResponse
    })
    afterAll(() => {
      globals.Response = originalResponse
    })

    it('GETs /api/admin/v1/deliveries/:id/cancellation-correction', async () => {
      const preview = {
        cancelledBy: 'RESTAURANT',
        blocked: null,
        choices: [
          { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
          { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        ],
        bill: null,
      }
      mockFetch.mockResolvedValueOnce(createMockResponse(preview))

      const result = await api.cancellationCorrection('del/1')

      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/deliveries/del%2F1/cancellation-correction')
      expect(init.method).toBe('GET')
      expect(init.headers['Authorization']).toBe('Bearer test-admin-token')
      expect(result).toEqual(preview)
    })

    it('POSTs /api/admin/v1/deliveries/:id/cancellation-correction with from, to, chargeEffect, reason', async () => {
      const input = {
        from: 'RESTAURANT' as const,
        to: 'CUSTOMER' as const,
        chargeEffect: 'WAIVED' as const,
        reason: 'Customer called to cancel',
      }
      mockFetch.mockResolvedValueOnce(createMockResponse({ cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED' }))

      const result = await api.correctCancellation('del-42', input)

      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/deliveries/del-42/cancellation-correction')
      expect(init.method).toBe('POST')
      expect(init.headers['Content-Type']).toBe('application/json')
      expect(JSON.parse(init.body)).toEqual(input)
      expect(result).toEqual({ cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED' })
    })

    it('POSTs /api/admin/v1/partner-charges/:id/waive with reason', async () => {
      const waivedLine = { id: 'ch-1', waivedAt: '2026-12-25T10:00:00Z' }
      mockFetch.mockResolvedValueOnce(createMockResponse(waivedLine))

      const result = await api.waive('ch-1', 'Wrong charge')

      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-charges/ch-1/waive')
      expect(init.method).toBe('POST')
      expect(JSON.parse(init.body)).toEqual({ reason: 'Wrong charge' })
      expect(result).toEqual(waivedLine)
    })

    it('POSTs /api/admin/v1/partner-charges/:id/put-back with reason', async () => {
      const restoredLine = { id: 'ch-1', waivedAt: null }
      mockFetch.mockResolvedValueOnce(createMockResponse(restoredLine))

      const result = await api.putBack('ch-1', 'Waived the wrong line')

      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/partner-charges/ch-1/put-back')
      expect(init.method).toBe('POST')
      expect(JSON.parse(init.body)).toEqual({ reason: 'Waived the wrong line' })
      expect(result).toEqual(restoredLine)
    })

    it('parses 409 CHARGES_WAIVED from the real server envelope through BackendAdminSdk middleware (AC-13)', async () => {
      const realSdk = new BackendAdminSdk({
        fetchApi: mockFetch,
        basePath: 'http://localhost:3000',
        accessToken: () => Promise.resolve('test-admin-token'),
      })
      const serverEnvelope = {
        error: true,
        result: [
          {
            code: 'CHARGES_WAIVED',
            message: 'Some of these charges are waived.',
            statusCode: 409,
            waived: ['ch-waived-1', 'ch-waived-2'],
          },
        ],
      }
      mockFetch.mockResolvedValueOnce(new FakeResponse(JSON.stringify(serverEnvelope), { status: 409 }))

      let caught: unknown
      try {
        await realSdk.partnerCharges().createBill({
          partnerId: 'p-1',
          month: '2026-11',
          chargeIds: ['ch-waived-1', 'ch-waived-2'],
        })
      } catch (err) {
        caught = err
      }

      expect(caught).toBeInstanceOf(ApiError)
      const apiErr = caught as ApiError
      expect(apiErr.code).toBe('CHARGES_WAIVED')
      expect(apiErr.statusCode).toBe(409)
      expect(apiErr.waived).toEqual(['ch-waived-1', 'ch-waived-2'])
      expect(waivedIds(apiErr)).toEqual(['ch-waived-1', 'ch-waived-2'])
      // Must not be misread as alreadyBilled (which would show the wrong "billed" wording).
      expect(alreadyBilledIds(apiErr)).toBeNull()
    })

    it('still parses 409 alreadyBilled from the real server envelope through BackendAdminSdk middleware (AC-13)', async () => {
      const realSdk = new BackendAdminSdk({
        fetchApi: mockFetch,
        basePath: 'http://localhost:3000',
        accessToken: () => Promise.resolve('test-admin-token'),
      })
      const serverEnvelope = {
        error: true,
        result: [
          {
            code: 'PARTNER_CHARGES_ALREADY_BILLED',
            message: 'Some charges are already billed.',
            statusCode: 409,
            alreadyBilled: ['ch-billed-1'],
          },
        ],
      }
      mockFetch.mockResolvedValueOnce(new FakeResponse(JSON.stringify(serverEnvelope), { status: 409 }))

      let caught: unknown
      try {
        await realSdk.partnerCharges().createBill({
          partnerId: 'p-1',
          month: '2026-11',
          chargeIds: ['ch-billed-1'],
        })
      } catch (err) {
        caught = err
      }

      expect(caught).toBeInstanceOf(ApiError)
      const apiErr = caught as ApiError
      expect(apiErr.statusCode).toBe(409)
      expect(apiErr.alreadyBilled).toEqual(['ch-billed-1'])
      expect(alreadyBilledIds(apiErr)).toEqual(['ch-billed-1'])
      expect(waivedIds(apiErr)).toBeNull()
    })
  })
})
