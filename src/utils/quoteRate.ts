import type { TFunction } from 'i18next'
import { formatMoney } from '@/i18n/format'
import type { Language } from '@/i18n/language'

// Checks if a numeric quote rate is a finite number of cents, 0 or more. Fractions are allowed (87.5 cents per
// km), as the backend allows them (row 252 review): its rule for this setting has no whole cents check.
export function isValidQuoteRate(rate: number): boolean {
  return Number.isFinite(rate) && rate >= 0
}

// Parses string input into a valid quote rate or null if empty or invalid.
export function parseQuoteRateInput(text: string): number | null {
  if (text.trim() === '') {
    return null
  }
  const rate = Number(text)
  return isValidQuoteRate(rate) ? rate : null
}

// The line under the rate box on the co-op settings page, in the reader's language (spec 0054):
// `t` is the function useTranslation gives a component, `language` sets how the amount reads.
export function describeQuoteRate(
  t: TFunction,
  language: Language,
  rate: number,
  currencyCode: string | null | undefined,
  distanceUnit: string | null | undefined,
): string {
  if (!isValidQuoteRate(rate)) {
    return t('settings.quoteRate.invalid')
  }
  if (rate === 0) {
    return t('settings.quoteRate.zero')
  }
  // Row 252 (decision run9.19): the rate in full, never rounded, since the line is how the representative checks what is
  // stored: 87.5 cents reads "0,875 €". Two euro digits, plus one for each decimal the cents carry (at most 20, Intl's limit).
  const money = formatMoney(rate, currencyCode, language, Math.min(20, 2 + centsDecimals(rate)))
  return t(distanceUnit === 'MILES' ? 'settings.quoteRate.amountPerMile' : 'settings.quoteRate.amountPerKilometre', {
    money,
  })
}

// How many decimals a number of cents carries: 87.5 has 1, 150 has 0. Read from the number's shortest text, so 87.5 is
// never taken for 87.4999… A very small or very large value written with an exponent ("1e-7") counts as none.
function centsDecimals(cents: number): number {
  const text = String(cents)
  if (text.includes('e')) return 0
  return text.split('.')[1]?.length ?? 0
}
