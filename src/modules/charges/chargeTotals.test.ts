import { formatTotals, formatAmounts, unbilledThisMonthText, amountsOf, lineCounts, countingLines, unbilledLines } from './chargeTotals'
import type { AmountTotalDto, PartnerChargeTotalsDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'

const tEnglish = createI18n('en').t

describe('chargeTotals (spec 0036, AC-4, AC-11, decision 109.4)', () => {
  describe('formatTotals', () => {
    it('shows one figure per currency joined with " · ", never a sum across currencies', () => {
      const totals: PartnerChargeTotalsDto[] = [
        { currencyCode: 'EUR', charged: 1000, billed: 400, unbilled: 600 },
        { currencyCode: 'USD', charged: 2000, billed: 500, unbilled: 1500 },
      ]

      const charged = formatTotals(totals, 'charged', 'en')
      expect(charged).toBe('€10.00 · US$20.00')

      const billed = formatTotals(totals, 'billed', 'en')
      expect(billed).toBe('€4.00 · US$5.00')

      const unbilled = formatTotals(totals, 'unbilled', 'en')
      expect(unbilled).toBe('€6.00 · US$15.00')
    })

    it('returns €0.00 for empty totals list', () => {
      expect(formatTotals([], 'charged', 'en')).toBe('€0.00')
    })
  })

  describe('formatAmounts', () => {
    it('formats a list of AmountTotalDto joined with " · "', () => {
      const amounts: AmountTotalDto[] = [
        { currencyCode: 'EUR', amount: 1250 },
        { currencyCode: 'GBP', amount: 800 },
      ]
      expect(formatAmounts(amounts, 'en')).toBe('€12.50 · £8.00')
    })
  })

  describe('unbilledThisMonthText', () => {
    it('returns "No charges this month" for an empty list of lines', () => {
      expect(unbilledThisMonthText(tEnglish, [], 'en')).toBe('No charges this month')
    })

    it('returns "No unbilled charges this month" when every line has a billId', () => {
      const lines = [
        { billId: 'bill-1', amount: 500, currencyCode: 'EUR' },
        { billId: 'bill-2', amount: 1000, currencyCode: 'EUR' },
      ]
      expect(unbilledThisMonthText(tEnglish, lines, 'en')).toBe('No unbilled charges this month')
    })

    it('returns "Unbilled charges this month: €12.40" for unbilled lines', () => {
      const lines = [
        { billId: 'bill-1', amount: 500, currencyCode: 'EUR' },
        { billId: null, amount: 1240, currencyCode: 'EUR' },
      ]
      expect(unbilledThisMonthText(tEnglish, lines, 'en')).toBe('Unbilled charges this month: €12.40')
    })

    it('counts an unbilled 0 charge as unbilled (decision 109.4: decided by billId, not amount)', () => {
      // An unbilled 0 charge must NOT say "No unbilled charges this month"
      const lines = [
        { billId: 'bill-1', amount: 500, currencyCode: 'EUR' },
        { billId: null, amount: 0, currencyCode: 'EUR' },
      ]
      expect(unbilledThisMonthText(tEnglish, lines, 'en')).toBe('Unbilled charges this month: €0.00')
    })

    it('joins multiple currencies in alphabetical order with " · "', () => {
      const lines = [
        { billId: null, amount: 1000, currencyCode: 'USD' },
        { billId: null, amount: 500, currencyCode: 'EUR' },
      ]
      expect(unbilledThisMonthText(tEnglish, lines, 'en')).toBe('Unbilled charges this month: €5.00 · US$10.00')
    })
  })
})

describe('chargeTotals (spec 0103, AC-13, AC-16)', () => {
  it('counts the lines behind each total', () => {
    expect(lineCounts([{ billId: 'b-1' }, { billId: null }, { billId: null }])).toEqual({
      charged: 3,
      billed: 1,
      unbilled: 2,
      waived: 0,
    })
    expect(lineCounts([])).toEqual({ charged: 0, billed: 0, unbilled: 0, waived: 0 })
  })

  it('adds lines up per currency, never across them', () => {
    expect(
      amountsOf([
        { amount: 100, currencyCode: 'USD' },
        { amount: 200, currencyCode: 'EUR' },
        { amount: 50, currencyCode: 'USD' },
      ])
    ).toEqual([
      { currencyCode: 'EUR', amount: 200 },
      { currencyCode: 'USD', amount: 150 },
    ])
  })
})

describe('chargeTotals with waived charges (spec 0110, AC-12)', () => {
  const waivedOnly = {
    id: 'c-waived',
    billId: null,
    amount: 900,
    currencyCode: 'EUR',
    waivedAt: '2026-11-15T10:00:00Z',
  }
  const lines = [
    { id: 'c-billed', billId: 'b-1', amount: 500, currencyCode: 'EUR', waivedAt: null },
    { id: 'c-unbilled', billId: null, amount: 700, currencyCode: 'EUR', waivedAt: null },
    waivedOnly,
  ]

  it('countingLines and unbilledLines leave waived lines out', () => {
    expect(countingLines(lines).map((l) => l.id)).toEqual(['c-billed', 'c-unbilled'])
    expect(unbilledLines(lines).map((l) => l.id)).toEqual(['c-unbilled'])
  })

  it('lineCounts excludes waived from charged, billed, and unbilled, and reports waived separately', () => {
    expect(lineCounts(lines)).toEqual({ charged: 2, billed: 1, unbilled: 1, waived: 1 })
    expect(lineCounts([waivedOnly])).toEqual({ charged: 0, billed: 0, unbilled: 0, waived: 1 })
  })

  it('formatTotals formats the waived key per currency and defaults missing waived to zero', () => {
    const totals: PartnerChargeTotalsDto[] = [
      { currencyCode: 'EUR', charged: 1200, billed: 500, unbilled: 700, waived: 900 },
      { currencyCode: 'USD', charged: 1000, billed: 1000, unbilled: 0 },
    ]
    expect(formatTotals(totals, 'waived', 'en')).toBe('€9.00 · US$0.00')
  })

  it('unbilledThisMonthText leaves waived charges out of the unbilled amount', () => {
    expect(unbilledThisMonthText(tEnglish, lines, 'en')).toBe('Unbilled charges this month: €7.00')
    // A restaurant with only waived charges (billId null) must never show them as unbilled.
    expect(unbilledThisMonthText(tEnglish, [waivedOnly], 'en')).toBe('No unbilled charges this month')
  })
})
