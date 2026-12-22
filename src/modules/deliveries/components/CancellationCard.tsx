import React from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/admin-web-components'
import type { DeliveryAdminDto, DeliveryEventAdminDto } from '@/backend-admin-sdk'
import { useFormat } from '@/i18n/useFormat'
import { statusText } from '@/utils/deliveryEventDisplay'
import { optionalDateTime } from '../utils/optionalDate'
import { foodRecordLines, riderNameOf } from '../utils/foodOutcome'
import { RecordFoodOutcomeDialog } from './RecordFoodOutcomeDialog'
import {
  cancelledByText,
  chargeLines,
  foodOutcomeText,
  paymentLines,
  PICKED_UP_STATUSES,
  wasAcceptedWhenCancelled,
} from '../utils/cancellationDisplay'

// Spec 0015, AC-13: who cancelled, from where, the restaurant's charge and the food. The rider's
// pay is the "Courier paid for cancellation" event in the timeline, with its amount and policy.
// Row 253: with a backend that sends them, every payment and charge on the delivery is listed, one line each, so money
// that moved before the cancel (a reassign's award, a split leg's charge) never reads as "None".
// Spec 0081: after a pickup the food line also says who recorded the outcome and when (`events` are the ones the page
// loaded for its timeline, left out when they could not be read), and an admin can record it for the rider.
export const CancellationCard: React.FC<{
  delivery: DeliveryAdminDto
  events?: DeliveryEventAdminDto[]
  courierNameById?: Map<string, string>
}> = ({ delivery, events, courierNameById }) => {
  // useTranslation gives t, which looks a key up in the reader's language. Hooks come before the
  // early return: React needs the same hooks in the same order on every render.
  const { t } = useTranslation()
  // Dates and money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  if (!delivery.cancelledAt) return null

  const afterPickup = !!delivery.cancelledFromStatus && PICKED_UP_STATUSES.includes(delivery.cancelledFromStatus)
  const accepted = wasAcceptedWhenCancelled(delivery.cancelledFromStatus)
  const charge = delivery.partnerCharge
  const none = [t('deliveries.cancellation.none')]
  // Each row's value is one or more lines. An older backend sends no lists (undefined): then the two rows say what
  // they said before row 253.
  const moneyRows: { label: string; lines: string[] }[] =
    delivery.payments && delivery.charges
      ? [
          { label: t('deliveries.cancellation.riderPayments'), lines: orNone(paymentLines(delivery.payments, t, f), none) },
          { label: t('deliveries.cancellation.restaurantCharges'), lines: orNone(chargeLines(delivery.charges, t, f), none) },
        ]
      : [
          {
            label: t('deliveries.cancellation.riderPay'),
            lines: [accepted ? t('deliveries.cancellation.riderPaid') : t('deliveries.cancellation.riderNotPaid')],
          },
          {
            label: t('deliveries.cancellation.restaurantCharge'),
            lines: [charge ? f.money(charge.amount, charge.currencyCode) : t('deliveries.cancellation.none')],
          },
        ]
  const rows: { label: string; lines: string[] }[] = [
    { label: t('deliveries.cancellation.whoAsked'), lines: [cancelledByText(delivery.cancelledBy, t)] },
    { label: t('deliveries.cancellation.cancelled'), lines: [optionalDateTime(f, delivery.cancelledAt)] },
    { label: t('deliveries.cancellation.cancelledFrom'), lines: [statusText(t, delivery.cancelledFromStatus)] },
    ...moneyRows,
    {
      label: t('deliveries.cancellation.food.label'),
      lines: [
        foodOutcomeText(delivery.cancelledFromStatus, delivery.foodOutcome, t),
        ...(afterPickup ? foodRecordLines(delivery, events, t, f) : []),
      ],
    },
  ]

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{t('deliveries.cancellation.title')}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          {rows.map((row) => (
            <React.Fragment key={row.label}>
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-medium break-words">
                {row.lines.map((line, index) => (
                  <div key={index}>{line}</div>
                ))}
              </dd>
            </React.Fragment>
          ))}
        </dl>
        {afterPickup ? (
          <RecordFoodOutcomeDialog delivery={delivery} riderName={riderNameOf(delivery, courierNameById)} />
        ) : null}
      </CardContent>
    </Card>
  )
}

// The lines, or the one "None" line when there are none.
function orNone(lines: string[], none: string[]): string[] {
  return lines.length > 0 ? lines : none
}
