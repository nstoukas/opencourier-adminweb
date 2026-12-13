import { describeQuoteRate as rawDescribeQuoteRate, isValidQuoteRate, parseQuoteRateInput } from './quoteRate'
import { createI18n } from '@/i18n/createI18n'

const t = createI18n('en').t
const describeQuoteRate = (
  rate: number,
  currencyCode: string | null | undefined,
  distanceUnit: string | null | undefined
) => rawDescribeQuoteRate(t, 'en', rate, currencyCode, distanceUnit)

describe('quoteRate utility', () => {
  describe('isValidQuoteRate', () => {
    it('returns true for positive integers and zero', () => {
      // Rates in minor currency units (cents): 150 = €1.50, 0 = no distance component
      expect(isValidQuoteRate(150)).toBe(true)
      expect(isValidQuoteRate(0)).toBe(true)
    })

    // Row 252 review ruling: the per km rate takes fractions, as the backend's rule for it does (no whole cents).
    it('returns true for a fractional rate (87.5 cents per km), as the backend accepts it (row 252)', () => {
      expect(isValidQuoteRate(87.5)).toBe(true)
      expect(isValidQuoteRate(1.5)).toBe(true)
      expect(isValidQuoteRate(0.25)).toBe(true)
    })

    it('returns false for negative numbers, NaN, or Infinity', () => {
      expect(isValidQuoteRate(-1)).toBe(false)
      expect(isValidQuoteRate(-0.5)).toBe(false)
      expect(isValidQuoteRate(NaN)).toBe(false)
      expect(isValidQuoteRate(Infinity)).toBe(false)
    })
  })

  describe('describeQuoteRate', () => {
    it('formats a valid rate per kilometer without dollar sign', () => {
      // 150 cents per km in EUR should describe 1.50 per kilometre
      const description = describeQuoteRate(150, 'EUR', 'KILOMETERS')
      expect(description).toContain('1.50')
      expect(description).toContain('kilometre')
      expect(description).not.toContain('$')
    })

    it('uses mile when distanceUnit is MILES', () => {
      const description = describeQuoteRate(150, 'EUR', 'MILES')
      expect(description).toContain('mile')
      expect(description).not.toContain('kilometre')
    })

    it('falls back to kilometre with no symbol when currency code and unit are missing', () => {
      const description = describeQuoteRate(150, '', '')
      expect(description).toContain('1.50')
      expect(description).not.toContain('€')
      expect(description).not.toContain('$')
      expect(description).toContain('kilometre')
    })

    it('explains that 0 rate means distance component is zero and riders get only base fee', () => {
      const description = describeQuoteRate(0, 'EUR', 'KILOMETERS')
      expect(description).toContain('0: the distance part of every DeliveryQuote is zero')
      expect(description).toContain('base fee')
    })

    it('returns validation prompt for a negative rate, without "whole" (row 252)', () => {
      const description = describeQuoteRate(-5, 'EUR', 'KILOMETERS')
      expect(description).toBe('Enter a number of cents, zero or more.')
      expect(rawDescribeQuoteRate(createI18n('el').t, 'el', -5, 'EUR', 'KILOMETERS')).toBe(
        'Γράψτε έναν αριθμό λεπτών (€), μηδέν ή περισσότερα.'
      )
    })

    // Row 252 (decision run9.19): the line under the box is how a representative checks what is stored, so a
    // fractional rate is shown in full, never rounded to the cent.
    it('shows a fractional rate in full: 87.5 cents reads €0.875 and 0,875 € (row 252)', () => {
      expect(describeQuoteRate(87.5, 'EUR', 'KILOMETERS')).toBe('€0.875 per kilometre of travel.')
      expect(rawDescribeQuoteRate(createI18n('el').t, 'el', 87.5, 'EUR', 'KILOMETERS')).toBe(
        '0,875\u00a0€ ανά χιλιόμετρο διαδρομής.'
      )
      expect(describeQuoteRate(12.345, 'EUR', 'KILOMETERS')).toBe('€0.12345 per kilometre of travel.')
    })

    it('keeps a whole rate at two digits: 150 reads €1.50 and 1,50 € (row 252)', () => {
      expect(describeQuoteRate(150, 'EUR', 'KILOMETERS')).toBe('€1.50 per kilometre of travel.')
      expect(rawDescribeQuoteRate(createI18n('el').t, 'el', 150, 'EUR', 'KILOMETERS')).toBe(
        '1,50\u00a0€ ανά χιλιόμετρο διαδρομής.'
      )
    })
  })

  describe('parseQuoteRateInput', () => {
    it('parses valid numeric string inputs into numbers', () => {
      expect(parseQuoteRateInput('150')).toBe(150)
      expect(parseQuoteRateInput('0')).toBe(0)
    })

    it('returns null for empty strings or whitespace (does not coerce to 0)', () => {
      // Number('') returns 0 in JS, so parseQuoteRateInput explicitly guards against empty string
      expect(parseQuoteRateInput('')).toBeNull()
      expect(parseQuoteRateInput('   ')).toBeNull()
    })

    it('parses a fractional rate as typed (row 252)', () => {
      expect(parseQuoteRateInput('87.5')).toBe(87.5)
      expect(parseQuoteRateInput(' 1.5 ')).toBe(1.5)
    })

    it('returns null for negative or non-numeric inputs', () => {
      expect(parseQuoteRateInput('-1')).toBeNull()
      expect(parseQuoteRateInput('-0.5')).toBeNull()
      expect(parseQuoteRateInput('abc')).toBeNull()
    })
  })
})
