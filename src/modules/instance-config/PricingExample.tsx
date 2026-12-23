import { useTranslation } from 'react-i18next'
import { useFormat } from '@/i18n/useFormat'
import { parseBaseFeeInput } from '@/utils/baseFee'
import { parseQuoteRateInput } from '@/utils/quoteRate'

// The distance the worked example uses, in the instance's own unit (spec 0010, AC-6).
export const EXAMPLE_DISTANCE = 3

export type PricingBreakdown = {
  baseFee: number
  distanceFee: number
  riderPay: number
  coopFee: number
  customerPays: number
}

// The same sums the backend makes for a quote (in cents; the rate alone may be a fraction, the rest are whole):
// distance fee = round(distance × rate) (simple-quote-calculation.service.ts),
// rider pay = base fee + distance fee, co-op fee = round(pay × fee% / 100), or 0 when the pay
// or the fee % is 0 or less (delivery-calculation.service.ts, calculateCoopFee),
// customer pays = rider pay + co-op fee. Null while a box does not hold a usable value.
export function pricingBreakdown(
  baseFeeText: string,
  rateText: string,
  feePercentText: string,
  distance: number = EXAMPLE_DISTANCE,
): PricingBreakdown | null {
  const baseFee = parseBaseFeeInput(baseFeeText)
  const rate = parseQuoteRateInput(rateText)
  const feePercent = feePercentText.trim() === '' ? NaN : Number(feePercentText)
  if (baseFee === null || rate === null || !Number.isFinite(feePercent)) return null
  const distanceFee = Math.round(distance * rate)
  const riderPay = baseFee + distanceFee
  const coopFee = riderPay <= 0 || feePercent <= 0 ? 0 : Math.round((riderPay * feePercent) / 100)
  return { baseFee, distanceFee, riderPay, coopFee, customerPays: riderPay + coopFee }
}

type Props = {
  baseFeeText: string
  rateText: string
  feePercentText: string
  currency: string
  distanceUnit: string
}

// The worked example beside the pricing boxes: what one 3 km (or 3 mile) delivery costs with the
// values in the boxes, saved or not. The last line is what the customer pays: delivery is
// charged to the customer, never billed through the restaurant (AGENTS.md, spec 0010 AC-7).
export function PricingExample({ baseFeeText, rateText, feePercentText, currency, distanceUnit }: Props) {
  // useTranslation gives t (a key to words); useFormat gives f, money as it reads in the reader's language.
  const { t } = useTranslation()
  const f = useFormat()
  const breakdown = pricingBreakdown(baseFeeText, rateText, feePercentText)
  const unit = t(distanceUnit === 'MILES' ? 'settings.pricingExample.unitMi' : 'settings.pricingExample.unitKm')
  const money = (cents: number) => f.money(cents, currency)

  return (
    <section
      aria-label={t('settings.pricingExample.name')}
      data-testid="pricing-example"
      className="max-w-md rounded-lg border p-4 text-sm"
    >
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t('settings.pricingExample.heading', { distance: EXAMPLE_DISTANCE, unit })}
      </p>
      {breakdown === null ? (
        <p className="text-muted-foreground">{t('settings.pricingExample.fillIn')}</p>
      ) : (
        <dl className="flex flex-col gap-1">
          <Row label={t('settings.pricingExample.baseFee')} value={money(breakdown.baseFee)} />
          <Row
            label={t('settings.pricingExample.distance', {
              distance: EXAMPLE_DISTANCE,
              unit,
              rate: money(Number(rateText)),
            })}
            value={money(breakdown.distanceFee)}
          />
          <Row label={t('settings.pricingExample.riderGets')} value={money(breakdown.riderPay)} strong />
          <Row
            label={t('settings.pricingExample.coopFee', { percent: feePercentText.trim() })}
            value={money(breakdown.coopFee)}
          />
          <Row
            label={t('settings.pricingExample.customerPays')}
            value={money(breakdown.customerPays)}
            strong
            className="mt-1 border-t border-border pt-2"
          />
        </dl>
      )}
    </section>
  )
}

// One line of the example: a <div> holding a <dt> and its <dd>, which is valid inside a <dl>.
function Row({ label, value, strong, className = '' }: { label: string; value: string; strong?: boolean; className?: string }) {
  return (
    <div
      className={`flex justify-between gap-4 ${strong ? 'font-semibold text-foreground' : 'text-muted-foreground'} ${className}`}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}
