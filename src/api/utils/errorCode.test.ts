import { ApiError } from '@/backend-admin-sdk'
import { errorCode, isBadInput } from './errorCode'

// Row 297: the windows that ask for a new login email decide by the server's code. A thrown value can be anything, so
// neither helper may throw or guess.
const ODD_VALUES: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['a string', 'RESTAURANT_NEEDS_EMAIL'],
  ['a number', 400],
  ['a plain Error (a lost connection)', new Error('Failed to fetch')],
  ['an empty object', {}],
  ['a code and a status of the wrong type', { code: 400, statusCode: '400' }],
]

describe('errorCode', () => {
  it("gives the server's own code", () => {
    expect(errorCode(new ApiError('RESTAURANT_NEEDS_EMAIL' as any, 'Give a new email.', 400))).toBe('RESTAURANT_NEEDS_EMAIL')
    expect(errorCode({ code: 'ACCOUNT_NEEDS_EMAIL' })).toBe('ACCOUNT_NEEDS_EMAIL')
  })

  it.each(ODD_VALUES)('gives undefined for %s', (_name, value) => {
    expect(errorCode(value)).toBeUndefined()
  })
})

describe('isBadInput', () => {
  it('is true only for a 400', () => {
    expect(isBadInput(new ApiError('ERROR' as any, 'email must be an email', 400))).toBe(true)
    for (const status of [401, 404, 409, 500]) {
      expect(isBadInput(new ApiError('ERROR' as any, 'no', status))).toBe(false)
    }
  })

  it.each(ODD_VALUES)('is false for %s', (_name, value) => {
    expect(isBadInput(value)).toBe(false)
  })
})
