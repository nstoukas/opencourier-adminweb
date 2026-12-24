import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  backendMessage,
  compactEmergencyPhone,
  isValidEmail,
  isValidPasswordPair,
  isValidRiderPhone,
  passwordProblem,
  riderPhoneToSend,
} from './courierAccountRules'
import { createI18n } from '@/i18n/createI18n'

const t = createI18n('en').t

describe('courierAccountRules (spec 0013, AC-3)', () => {
  describe('riderPhoneToSend', () => {
    it('removes spaces and tabs from phone number', () => {
      expect(riderPhoneToSend('+30 690 000 0000')).toBe('+306900000000')
      expect(riderPhoneToSend('  +30 \t 690 123 4567  ')).toBe('+306901234567')
    })

    it.each([
      ['+30 (0)690 000 0000', '+306900000000'],
      ['+30-690-000-0000', '+306900000000'],
      ['(+30) 690.000.0000', '+306900000000'],
      ['+3006900000000', '+306900000000'],
      ['+39 06 6982 1234', '+390669821234'],
      ['+1 (555) 123-4567', '+15551234567'],
    ])('row 384: %s is sent as %s, and passes', (typed, sent) => {
      expect(riderPhoneToSend(typed)).toBe(sent)
      expect(isValidRiderPhone(typed)).toBe(true)
    })

    it.each([
      '+30 (0)690 000 000',
      '+30 (0)690 000 00000',
      '+30 00 690 000 0000',
      '+0306900000000',
      '+30 690 000 0000 ext 2',
      '690-000-0000',
      '+1234567',
      '() - .',
    ])('row 384: %s is refused', (typed) => {
      expect(isValidRiderPhone(typed)).toBe(false)
    })
  })

  describe('isValidRiderPhone (phone with spaces accepted, without plus or 7/16 digits refused)', () => {
    it('accepts valid phone numbers with spaces', () => {
      expect(isValidRiderPhone('+30 690 000 0000')).toBe(true)
      expect(isValidRiderPhone('+1 555 123 4567')).toBe(true)
    })

    it('accepts boundary digit counts: 8 digits and 15 digits with plus', () => {
      // 8 digits (minimum)
      expect(isValidRiderPhone('+12345678')).toBe(true)
      // 15 digits (maximum)
      expect(isValidRiderPhone('+123456789012345')).toBe(true)
    })

    it('refuses phone number without a plus', () => {
      expect(isValidRiderPhone('306900000000')).toBe(false)
      expect(isValidRiderPhone('6900000000')).toBe(false)
      expect(isValidRiderPhone('00306900000000')).toBe(false)
    })

    it('refuses phone number with 7 digits (too short)', () => {
      expect(isValidRiderPhone('+1234567')).toBe(false)
      expect(isValidRiderPhone('+30 69 00')).toBe(false)
    })

    it('refuses phone number with 16 digits (too long)', () => {
      expect(isValidRiderPhone('+1234567890123456')).toBe(false)
      expect(isValidRiderPhone('+30 690 0000 0000 0000')).toBe(false)
    })

    it('refuses empty string or non-digit characters', () => {
      expect(isValidRiderPhone('')).toBe(false)
      expect(isValidRiderPhone('   ')).toBe(false)
      expect(isValidRiderPhone('+30690abc0000')).toBe(false)
    })
  })

  describe('compactEmergencyPhone (row 264: international callable number)', () => {
    it('strips spaces, brackets, dashes, and dots and keeps a valid international number', () => {
      expect(compactEmergencyPhone('+30 690 000 0000')).toBe('+306900000000')
      expect(compactEmergencyPhone('+30 (690) 000-00.00')).toBe('+306900000000')
      // Boundary lengths: 7 digits (minimum) and 15 digits (maximum), starting with 1-9
      expect(compactEmergencyPhone('+1234567')).toBe('+1234567')
      expect(compactEmergencyPhone('+123456789012345')).toBe('+123456789012345')
    })

    it('returns empty string when blank or formatting-only, so an admin can clear the emergency phone', () => {
      expect(compactEmergencyPhone('')).toBe('')
      expect(compactEmergencyPhone('   ')).toBe('')
      expect(compactEmergencyPhone('() - .')).toBe('')
    })

    it('returns null for local numbers, leading 0 after +, wrong lengths, or letters', () => {
      expect(compactEmergencyPhone('6900000000')).toBeNull()
      expect(compactEmergencyPhone('210 1234567')).toBeNull()
      expect(compactEmergencyPhone('+0306900000000')).toBeNull()
      expect(compactEmergencyPhone('+123456')).toBeNull()
      expect(compactEmergencyPhone('+1234567890123456')).toBeNull()
      expect(compactEmergencyPhone('+30 690abc0000')).toBeNull()
    })
  })

  describe('isValidEmail (shape check)', () => {
    it('accepts valid email addresses and trims whitespace', () => {
      expect(isValidEmail('rider@example.com')).toBe(true)
      expect(isValidEmail('  rider.name@volos.coop  ')).toBe(true)
      expect(isValidEmail('a@b.co')).toBe(true)
    })

    it('refuses invalid email addresses', () => {
      expect(isValidEmail('')).toBe(false)
      expect(isValidEmail('notanemail')).toBe(false)
      expect(isValidEmail('rider@')).toBe(false)
      expect(isValidEmail('@domain.com')).toBe(false)
      expect(isValidEmail('rider@domain')).toBe(false)
      expect(isValidEmail('rider @domain.com')).toBe(false)
    })
  })

  describe('isValidPasswordPair (8 to 72 characters, passwords match)', () => {
    it('accepts matching passwords between 8 and 72 characters', () => {
      const minPw = 'a'.repeat(PASSWORD_MIN)
      const maxPw = 'a'.repeat(PASSWORD_MAX)
      const normalPw = 'strongPassword123'

      expect(isValidPasswordPair(minPw, minPw)).toBe(true)
      expect(isValidPasswordPair(maxPw, maxPw)).toBe(true)
      expect(isValidPasswordPair(normalPw, normalPw)).toBe(true)
    })

    it('refuses matching passwords under 8 characters or over 72 characters', () => {
      const shortPw = 'a'.repeat(PASSWORD_MIN - 1)
      const longPw = 'a'.repeat(PASSWORD_MAX + 1)

      expect(isValidPasswordPair(shortPw, shortPw)).toBe(false)
      expect(isValidPasswordPair(longPw, longPw)).toBe(false)
    })

    it('refuses passwords that do not match confirm', () => {
      expect(isValidPasswordPair('validPass123', 'differentPass123')).toBe(false)
    })
  })

  describe('passwordProblem (three messages)', () => {
    it('returns "At least 8 characters." when password length is between 1 and 7', () => {
      expect(passwordProblem('short', '', t)).toBe(`At least ${PASSWORD_MIN} characters.`)
      expect(passwordProblem('1234567', '1234567', t)).toBe(`At least ${PASSWORD_MIN} characters.`)
    })

    it('returns "At most 72 characters." when password length exceeds 72', () => {
      const longPw = 'x'.repeat(PASSWORD_MAX + 1)
      expect(passwordProblem(longPw, longPw, t)).toBe(`At most ${PASSWORD_MAX} characters.`)
    })

    it('returns "The two passwords do not match." when confirm is entered and differs', () => {
      expect(passwordProblem('validPassword123', 'mismatch', t)).toBe('The two passwords do not match.')
    })

    it('returns null when valid and matching, or when both are empty', () => {
      expect(passwordProblem('', '', t)).toBeNull()
      expect(passwordProblem('validPassword123', 'validPassword123', t)).toBeNull()
      // Password valid length, confirm not typed yet: no error yet
      expect(passwordProblem('validPassword123', '', t)).toBeNull()
    })
  })

  describe('backendMessage (extracts message or returns fallback)', () => {
    const fallback = 'Something went wrong. Please try again.'

    it('returns the error string message when present', () => {
      const err = { message: 'That phone is already used by another rider.' }
      expect(backendMessage(err, fallback)).toBe('That phone is already used by another rider.')
    })

    it('returns the fallback for null or undefined', () => {
      expect(backendMessage(null, fallback)).toBe(fallback)
      expect(backendMessage(undefined, fallback)).toBe(fallback)
    })

    it('returns the fallback for a plain string error', () => {
      expect(backendMessage('Network Error', fallback)).toBe(fallback)
    })

    it('returns the fallback for an object without message or with non-string/empty message', () => {
      expect(backendMessage({}, fallback)).toBe(fallback)
      expect(backendMessage({ status: 500 }, fallback)).toBe(fallback)
      expect(backendMessage({ message: '' }, fallback)).toBe(fallback)
      expect(backendMessage({ message: 404 }, fallback)).toBe(fallback)
      expect(backendMessage({ message: null }, fallback)).toBe(fallback)
    })

    it('joins a message array of strings with spaces (spec 0013, review fixes)', () => {
      const err = { message: ['email must be an email', 'phone must be a valid phone number'] }
      expect(backendMessage(err, fallback)).toBe('email must be an email phone must be a valid phone number')
      expect(backendMessage({ message: ['single error'] }, fallback)).toBe('single error')
    })

    it('returns the fallback for an empty array or an array of non-strings or empty strings', () => {
      expect(backendMessage({ message: [] }, fallback)).toBe(fallback)
      expect(backendMessage({ message: [123, null, undefined, {}] }, fallback)).toBe(fallback)
      expect(backendMessage({ message: ['', ''] }, fallback)).toBe(fallback)
    })
  })
})

// Row 349: a Greek number written with a 0 before it can't be dialled so. The same samples stand in the backend, adminweb
// and the rider app, because each has its own copy of the rule.
describe('compactEmergencyPhone: a Greek number with an extra 0 (row 349)', () => {
  it.each([
    ['+30 (0)691 234 5678', '+306912345678'],
    ['+30 0691 234 5678', '+306912345678'],
    ['+3006912345678', '+306912345678'],
    ['(+30) (0) 24210-12.345', '+302421012345'],
  ])('%s is kept as %s', (typed, kept) => {
    expect(compactEmergencyPhone(typed)).toBe(kept)
  })

  it.each([
    ['one digit short', '+30 (0)691 234 567'],
    ['one digit long', '+30 (0)691 234 56789'],
    ['two extra zeros', '+30 00 691 234 5678'],
    ['still a 0 after the extra one', '+30 (0)091 234 5678'],
    ['short', '+30 0112 3456'],
  ])('refuses any other +30 0…: %s (%s)', (_what, typed) => {
    expect(compactEmergencyPhone(typed)).toBeNull()
  })

  it.each([
    ['Italian, which keeps its 0', '+39 06 6982 1234', '+390669821234'],
    ['French with a 0', '+33 (0)6 12 34 56 78', '+330612345678'],
    ['American, 300 inside', '+1 300 555 0199', '+13005550199'],
    ['Greek without the extra 0', '+30 691 234 5678', '+306912345678'],
    ['Greek with a 0 further in', '+30 690 000 0000', '+306900000000'],
  ])('%s stays as typed: %s', (_what, typed, kept) => {
    expect(compactEmergencyPhone(typed)).toBe(kept)
  })
})
