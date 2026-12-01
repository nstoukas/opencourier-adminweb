import { EnumDeliveryStatus } from '@/shared-types'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { ApiError } from '@/backend-admin-sdk/src/errors'
import {
  athensWallTime,
  athensWallTimeToIso,
  canFinishForRider,
  proofRules,
  riderSetOfflineOf,
} from './finishForRider'

describe('finishForRider utilities (spec 0055, AC-7, AC-9)', () => {
  describe('canFinishForRider', () => {
    it('returns true only for PICKED_UP, ON_THE_WAY, and COURIER_ARRIVED_AT_DROPOFF_LOCATION', () => {
      const allowed = new Set<string>([
        EnumDeliveryStatus.PICKED_UP,
        EnumDeliveryStatus.ON_THE_WAY,
        EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
      ])

      for (const status of Object.values(EnumDeliveryStatus)) {
        expect(canFinishForRider(status)).toBe(allowed.has(status))
      }
    })

    it('returns false for null, undefined, empty, or unknown status strings', () => {
      expect(canFinishForRider(null)).toBe(false)
      expect(canFinishForRider(undefined)).toBe(false)
      expect(canFinishForRider('')).toBe(false)
      expect(canFinishForRider('UNKNOWN_STATUS')).toBe(false)
    })
  })

  describe('athensWallTime and athensWallTimeToIso', () => {
    it('converts a winter Athens time (UTC+2) to the right UTC ISO string and back', () => {
      // January in Athens is EET (UTC+2)
      expect(athensWallTimeToIso('2026-01-15T14:30')).toBe('2026-01-15T12:30:00.000Z')
      expect(athensWallTime(new Date('2026-01-15T12:30:00.000Z'))).toBe('2026-01-15T14:30')
    })

    it('converts a summer Athens time (UTC+3) to the right UTC ISO string and back', () => {
      // July in Athens is EEST (UTC+3)
      expect(athensWallTimeToIso('2026-07-15T14:30')).toBe('2026-07-15T11:30:00.000Z')
      expect(athensWallTime(new Date('2026-07-15T11:30:00.000Z'))).toBe('2026-07-15T14:30')
    })

    it('formats midnight with hour 00 rather than 24', () => {
      // 2026-01-14T22:05Z is 2026-01-15 00:05 in Athens (UTC+2)
      expect(athensWallTime(new Date('2026-01-14T22:05:00.000Z'))).toBe('2026-01-15T00:05')
      expect(athensWallTimeToIso('2026-01-15T00:05')).toBe('2026-01-14T22:05:00.000Z')
    })

    it('round trips every minute on the autumn clock change day 2026-10-25 except the repeated hour', () => {
      // On 2026-10-25, Athens switches from EEST (UTC+3) to EET (UTC+2) at 01:00 UTC (04:00 -> 03:00).
      // The Athens day starts at 2026-10-24T21:00Z and ends at 2026-10-25T21:59Z.
      // 00:00Z to 00:59Z is the first 03:00-03:59 (summer time), which repeats an hour later at 01:00Z-01:59Z.
      const startMs = Date.UTC(2026, 9, 24, 21, 0)
      const endMs = Date.UTC(2026, 9, 25, 22, 0)
      const repeatedStartMs = Date.UTC(2026, 9, 25, 0, 0)
      const repeatedEndMs = Date.UTC(2026, 9, 25, 1, 0)

      for (let ms = startMs; ms < endMs; ms += 60_000) {
        if (ms >= repeatedStartMs && ms < repeatedEndMs) continue
        const instant = new Date(ms)
        const wall = athensWallTime(instant)
        expect(athensWallTimeToIso(wall)).toBe(instant.toISOString())
      }

      // Pin the exact boundaries around the autumn fallback
      expect(athensWallTime(new Date('2026-10-24T23:59:00.000Z'))).toBe('2026-10-25T02:59')
      expect(athensWallTimeToIso('2026-10-25T02:59')).toBe('2026-10-24T23:59:00.000Z')
      expect(athensWallTime(new Date('2026-10-25T01:00:00.000Z'))).toBe('2026-10-25T03:00')
      expect(athensWallTimeToIso('2026-10-25T03:00')).toBe('2026-10-25T01:00:00.000Z')
    })

    it('round trips every minute on the spring clock change day 2027-03-28', () => {
      // On 2027-03-28, Athens switches from EET (UTC+2) to EEST (UTC+3) at 01:00 UTC (02:59 -> 04:00).
      // The Athens day starts at 2027-03-27T22:00Z and ends at 2027-03-28T20:59Z (23 hours long).
      const startMs = Date.UTC(2027, 2, 27, 22, 0)
      const endMs = Date.UTC(2027, 2, 28, 21, 0)

      for (let ms = startMs; ms < endMs; ms += 60_000) {
        const instant = new Date(ms)
        const wall = athensWallTime(instant)
        expect(athensWallTimeToIso(wall)).toBe(instant.toISOString())
      }

      // Pin the exact boundaries around the spring forward jump
      expect(athensWallTime(new Date('2027-03-28T00:59:00.000Z'))).toBe('2027-03-28T02:59')
      expect(athensWallTimeToIso('2027-03-28T02:59')).toBe('2027-03-28T00:59:00.000Z')
      expect(athensWallTime(new Date('2027-03-28T01:00:00.000Z'))).toBe('2027-03-28T04:00')
      expect(athensWallTimeToIso('2027-03-28T04:00')).toBe('2027-03-28T01:00:00.000Z')
    })

    it('returns null for empty or malformed values', () => {
      expect(athensWallTimeToIso('')).toBeNull()
      expect(athensWallTimeToIso('not-a-date')).toBeNull()
      expect(athensWallTimeToIso('2026-07-15')).toBeNull()
      expect(athensWallTimeToIso('2026-07-15 14:30')).toBeNull()
      expect(athensWallTimeToIso('2026-07-15T14:30:00Z')).toBeNull()
      expect(athensWallTimeToIso('2026-7-5T9:00')).toBeNull()
    })
  })

  describe('proofRules', () => {
    it('extracts each individual proof rule from dropoffVerification', () => {
      expect(proofRules({ signature: true })).toEqual(['signature'])
      expect(proofRules({ identification: { minAge: 18 } })).toEqual(['identification'])
      expect(proofRules({ picture: true })).toEqual(['picture'])
      expect(proofRules({ pincode: { enabled: true } })).toEqual(['pincode'])
      expect(proofRules({ barcodes: [{ value: '123456', type: 'EAN13' }] })).toEqual(['barcodes'])
    })

    it('returns all active rules in order when multiple are set', () => {
      expect(
        proofRules({
          signature: true,
          identification: { minAge: 21 },
          picture: true,
          pincode: { enabled: true },
          barcodes: [{ value: 'abc', type: 'CODE128' }],
        }),
      ).toEqual(['signature', 'identification', 'picture', 'pincode', 'barcodes'])
    })

    it('returns empty array for null, undefined, non-objects, or empty objects', () => {
      expect(proofRules(null)).toEqual([])
      expect(proofRules(undefined)).toEqual([])
      expect(proofRules('SIGNATURE')).toEqual([])
      expect(proofRules({})).toEqual([])
    })

    it('treats minAge 0, disabled flags, and empty barcodes as no rule', () => {
      expect(
        proofRules({
          signature: false,
          identification: { minAge: 0 },
          picture: false,
          pincode: { enabled: false },
          barcodes: [],
        }),
      ).toEqual([])
      expect(proofRules({ identification: { minAge: -1 } })).toEqual([])
      expect(proofRules({ identification: { minAge: '18' } })).toEqual([])
      expect(proofRules({ identification: null, pincode: null })).toEqual([])
    })
  })

  describe('riderSetOfflineOf through the real SDK error conversion', () => {
    it('returns true for a 409 FINISH_ALREADY_MOVED body with riderSetOffline: true converted by BackendAdminSdk', () => {
      const sdk = new BackendAdminSdk({ accessToken: 'test-token' })
      // Use the SDK's real convertApiError path rather than a hand-crafted plain object
      const apiError = (sdk as any).convertApiError({
        code: 'FINISH_ALREADY_MOVED',
        message: 'This delivery has already moved on.',
        statusCode: 409,
        riderSetOffline: true,
      })

      expect(apiError).toBeInstanceOf(ApiError)
      expect(apiError.riderSetOffline).toBe(true)
      expect(riderSetOfflineOf(apiError)).toBe(true)
    })

    it('returns true when a real HTTP 409 response passes through finishForRider SDK middleware', async () => {
      const payload = {
        error: true,
        result: {
          code: 'FINISH_ALREADY_MOVED',
          message: 'This delivery has already moved on.',
          statusCode: 409,
          riderSetOffline: true,
        },
      }
      // Minimal Response-like object for JSDOM (BaseAPI.fetchApi calls response.clone() before middleware.post)
      const mockResponse: any = {
        ok: false,
        status: 409,
        headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
        json: () => Promise.resolve(payload),
        clone() {
          return mockResponse
        },
      }
      const sdk = new BackendAdminSdk({
        accessToken: 'test-token',
        fetchApi: (() => Promise.resolve(mockResponse)) as unknown as typeof fetch,
      })

      let caught: unknown
      try {
        await sdk.deliveries().finishForRider({
          id: 'del-race-1',
          deliveryFinishForRiderAdminInput: {
            reason: 'Phone died',
            deliveredAt: '2026-12-01T10:00:00.000Z',
            setRiderOffline: true,
          },
        })
      } catch (err) {
        caught = err
      }

      expect(caught).toBeInstanceOf(ApiError)
      expect((caught as ApiError).code).toBe('FINISH_ALREADY_MOVED')
      expect((caught as ApiError).statusCode).toBe(409)
      expect((caught as ApiError).riderSetOffline).toBe(true)
      expect(riderSetOfflineOf(caught)).toBe(true)
    })

    it('returns false when riderSetOffline is false or omitted, or for other error codes', () => {
      const sdk = new BackendAdminSdk({ accessToken: 'test-token' })

      const movedNotOffline = (sdk as any).convertApiError({
        code: 'FINISH_ALREADY_MOVED',
        message: 'This delivery has already moved on.',
        statusCode: 409,
        riderSetOffline: false,
      })
      expect(riderSetOfflineOf(movedNotOffline)).toBe(false)

      const movedOmitted = (sdk as any).convertApiError({
        code: 'FINISH_ALREADY_MOVED',
        message: 'This delivery has already moved on.',
        statusCode: 409,
      })
      expect(riderSetOfflineOf(movedOmitted)).toBe(false)

      const otherCode = (sdk as any).convertApiError({
        code: 'FINISH_NOT_AFTER_PICKUP',
        message: 'Only a picked up delivery can be marked delivered for the rider.',
        statusCode: 409,
        riderSetOffline: true,
      })
      expect(riderSetOfflineOf(otherCode)).toBe(false)

      expect(riderSetOfflineOf(null)).toBe(false)
      expect(riderSetOfflineOf(undefined)).toBe(false)
      expect(riderSetOfflineOf(new Error('network'))).toBe(false)
    })
  })
})
