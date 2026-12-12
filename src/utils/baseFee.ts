import type { TFunction } from 'i18next'
import { formatMoney } from '@/i18n/format'
import type { Language } from '@/i18n/language'

// The base fee is a whole number of cents, 0 or more (the backend's `mustBeWholeCents`). Unlike the per km
// rate, a fraction is refused: the backend stores the fee on each quote as is.
export function isValidBaseFee(fee: number): boolean {
  return Number.isFinite(fee) && Number.isInteger(fee) && fee >= 0
}

// The text of the base fee box as a fee, or null when it is empty or not a valid fee.
export function parseBaseFeeInput(text: string): number | null {
  if (text.trim() === '') {
    return null
  }
  const fee = Number(text)
  return isValidBaseFee(fee) ? fee : null
}

// The line under the base fee box on the co-op settings page, in the reader's language (spec 0054):
// `t` is the function useTranslation gives a component, `language` sets how the amount reads.
export function describeBaseFee(
  t: TFunction,
  language: Language,
  fee: number | null,
  currencyCode: string | null | undefined,
): string {
  if (fee === null || !isValidBaseFee(fee)) {
    return t('settings.baseFee.invalid')
  }
  if (fee === 0) {
    return t('settings.baseFee.zero')
  }
  return t('settings.baseFee.amount', { money: formatMoney(fee, currencyCode, language) })
}
