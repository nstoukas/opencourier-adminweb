import type { TFunction } from 'i18next'
import type { AmountTotalDto, PartnerChargeTotalsDto } from '@/backend-admin-sdk'
import { formatMoney } from '@/i18n/format'
import type { Language } from '@/i18n/language'

// Money here reads in the language passed last ("3,38 €" in Greek, "€3.38" in English); a page passes
// the reader's language (useFormat().language), the Greek statement passes 'el'.

// One figure per currency, joined with " · " and never added across currencies (spec 0036, AC-4).
export function formatTotals(
  totals: PartnerChargeTotalsDto[],
  key: keyof ReturnType<typeof lineCounts>,
  language: Language
): string {
  if (totals.length === 0) return formatMoney(0, 'EUR', language)
  return totals.map((total) => formatMoney(total[key] ?? 0, total.currencyCode, language)).join(' · ')
}

export function formatAmounts(totals: AmountTotalDto[], language: Language): string {
  return totals.map((total) => formatMoney(total.amount, total.currencyCode, language)).join(' · ')
}

// The lines' sums, one per currency in the order of their codes, never added across currencies.
export function amountsOf(lines: { amount: number; currencyCode: string }[]): AmountTotalDto[] {
  const byCurrency = new Map<string, number>()
  for (const line of lines) byCurrency.set(line.currencyCode, (byCurrency.get(line.currencyCode) ?? 0) + line.amount)
  return Array.from(byCurrency.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, amount]) => ({ currencyCode, amount }))
}

// Spec 0110 (AC-12): the lines the restaurant owes or has been billed for: every one but those the co-op took back.
// `<Line extends ...>`: any kind of line that may carry waivedAt, and the same kind comes out.
export function countingLines<Line extends { waivedAt?: string | null }>(lines: Line[]): Line[] {
  return lines.filter((line) => !line.waivedAt)
}

// The lines a bill can still cover.
export function unbilledLines<Line extends { billId: string | null; waivedAt?: string | null }>(lines: Line[]): Line[] {
  return countingLines(lines).filter((line) => line.billId === null)
}

// How many of a month's lines stand behind each of its totals (spec 0103, AC-13).
export function lineCounts(
  lines: { billId: string | null; waivedAt?: string | null }[]
): Record<'charged' | 'billed' | 'unbilled' | 'waived', number> {
  const charged = countingLines(lines).length
  const unbilled = unbilledLines(lines).length
  return { charged, billed: charged - unbilled, unbilled, waived: lines.length - charged }
}

// The line on a restaurant's own page (AC-11), from its current month's lines. Whether a line is
// billed decides the wording, not its amount: a charge of 0 is still an unbilled charge.
export function unbilledThisMonthText(
  t: TFunction,
  lines: { billId: string | null; amount: number; currencyCode: string; waivedAt?: string | null }[],
  language: Language
): string {
  if (lines.length === 0) return t('charges.unbilledLine.none')
  const unbilled = unbilledLines(lines)
  if (unbilled.length === 0) return t('charges.unbilledLine.noneUnbilled')
  return t('charges.unbilledLine.unbilled', { amounts: formatAmounts(amountsOf(unbilled), language) })
}
