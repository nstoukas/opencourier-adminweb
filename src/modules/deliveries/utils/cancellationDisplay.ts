import type { TFunction } from 'i18next'
import type { DeliveryChargeAdmin, DeliveryPaymentAdmin, PartnerChargeReason } from '@/backend-admin-sdk'
import { reasonText } from '@/modules/charges/chargeWording'

// Spec 0015: the words the admin reads about a cancelled delivery. Private copies of the backend's
// EnumCancelledBy and EnumFoodOutcome values, like the other enums in src/shared-types.
// The words themselves are in the language files (`deliveries.cancelledBy.*`, spec 0054).

export type CancelledBy = 'RESTAURANT' | 'CUSTOMER' | 'COOP'

// The statuses in which the rider had the food when the job was cancelled: it goes back, and the
// rider records what happened to it.
// Spec 0055: also the statuses in which an admin may mark the delivery delivered for its rider.
export const PICKED_UP_STATUSES = ['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION']

// A rider had accepted the job: the cancellation pays them (and charges a restaurant that asked).
const ONGOING_STATUSES = [
  'ACCEPTED',
  'DISPATCHED',
  'COURIER_ARRIVED_AT_PICKUP_LOCATION',
  ...PICKED_UP_STATUSES,
]

// Who asked for the cancellation, in the reader's language; an unknown value reads as itself.
export function cancelledByText(value: string | null | undefined, t: TFunction): string {
  if (!value) return '—'
  // defaultValue is what i18next returns when the key does not exist.
  return t(`deliveries.cancelledBy.${value}`, { defaultValue: value })
}

export function wasAcceptedWhenCancelled(cancelledFromStatus: string | null | undefined): boolean {
  return !!cancelledFromStatus && ONGOING_STATUSES.includes(cancelledFromStatus)
}

// What happened to the food, in words: only a job cancelled after pickup has food to return.
export function foodOutcomeText(
  cancelledFromStatus: string | null | undefined,
  foodOutcome: string | null | undefined,
  t: TFunction
): string {
  if (!cancelledFromStatus || !PICKED_UP_STATUSES.includes(cancelledFromStatus)) {
    return t('deliveries.cancellation.food.noFood')
  }
  if (foodOutcome === 'RETURNED') return t('deliveries.cancellation.food.returned')
  if (foodOutcome === 'NOT_RETURNED') return t('deliveries.cancellation.food.notReturned')
  return t('deliveries.cancellation.food.notRecorded')
}

// The money formatter these lines need (useFormat's `money`), so a test can pass a plain one.
type MoneyFormat = { money: (cents: number, currencyCode: string) => string }

// Row 253: one line per payment to a rider on the delivery: who, how much, and why. A payout later counted inside the
// same rider's pay for the delivery (spec 0068) says so, since it adds nothing to what they earn.
// Row 419: a cancelled job paid less than its offer, because harsh weather was left out, says that too.
export function paymentLines(payments: DeliveryPaymentAdmin[], t: TFunction, f: MoneyFormat): string[] {
  return payments.map((payment) => {
    const words = t(`deliveries.cancellation.paymentReason.${payment.reason}`, { defaultValue: payment.reason })
    const reason = payment.withoutWeather ? `${words}, ${t('deliveries.cancellation.paymentWithoutWeather')}` : words
    const line = t('deliveries.cancellation.paymentLine', {
      name: payment.courierName || payment.courierId.slice(-6),
      amount: f.money(payment.amount, payment.currencyCode),
      reason,
    })
    return payment.settledAt ? `${line}, ${t('deliveries.cancellation.paymentSettled')}` : line
  })
}

// Row 253: one line per charge to the restaurant on the delivery, worded as the charges pages word its reason.
export function chargeLines(charges: DeliveryChargeAdmin[], t: TFunction, f: MoneyFormat): string[] {
  return charges.map((charge) =>
    t('deliveries.cancellation.chargeLine', {
      amount: f.money(charge.amount, charge.currencyCode),
      // `as`: the answer types the reason as plain text; reasonText words the four it knows and shows any other as itself.
      reason: reasonText(t, {
        reason: charge.reason as PartnerChargeReason,
        waitMinutes: null,
        removalLabel: null,
        splitWait: false,
      }),
    })
  )
}
