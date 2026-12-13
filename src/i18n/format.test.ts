// Row 252 (decision run9.19): formatMoney takes an optional most fraction digits, so the per km rate's line can
// show a fraction of a cent in full. Left out, every other caller reads with two digits as before.
import { formatMoney } from './format'

describe('formatMoney (row 252: an optional digit count)', () => {
  it('reads two digits when the count is left out, in English and Greek', () => {
    expect(formatMoney(150, 'EUR', 'en')).toBe('€1.50')
    expect(formatMoney(150, 'EUR', 'el')).toBe('1,50\u00a0€')
    // A fraction of a cent is rounded with the default count, as every caller but the rate expects.
    expect(formatMoney(87.5, 'EUR', 'en')).toBe('€0.88')
    expect(formatMoney(87.5, 'EUR', 'el')).toBe('0,88\u00a0€')
  })

  it('shows up to the given digits, keeping at least two', () => {
    expect(formatMoney(87.5, 'EUR', 'en', 3)).toBe('€0.875')
    expect(formatMoney(87.5, 'EUR', 'el', 3)).toBe('0,875\u00a0€')
    expect(formatMoney(150, 'EUR', 'el', 3)).toBe('1,50\u00a0€')
    // A count under two never drops the cents.
    expect(formatMoney(150, 'EUR', 'en', 0)).toBe('€1.50')
  })

  it('uses the digit count without a currency or with an unusable code', () => {
    expect(formatMoney(87.5, null, 'el', 3)).toBe('0,875')
    expect(formatMoney(87.5, 'XX1', 'en', 3)).toBe('0.875')
  })
})
