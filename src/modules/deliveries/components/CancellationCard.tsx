import { CardActions, DetailCard } from '@/components/details/DetailCard'
import React from 'react'
import { useTranslation } from 'react-i18next'
import type { DeliveryAdminDto, DeliveryEventAdminDto } from '@/backend-admin-sdk'
import { useFormat } from '@/i18n/useFormat'
import { statusText } from '@/utils/deliveryEventDisplay'
import { optionalDateTime } from '../utils/optionalDate'
import { foodRecordLines, riderNameOf } from '../utils/foodOutcome'
import { CorrectCancellationDialog } from './CorrectCancellationDialog'
import { RecordFoodOutcomeDialog } from './RecordFoodOutcomeDialog'
import { RestaurantChargeLines } from './RestaurantChargeLines'
import {
  cancelledByText,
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
// Spec 0110: an admin can correct who cancelled, and waive a charge or put it back. A dispatcher sees the result only.
export const CancellationCard: React.FC<{
  delivery: DeliveryAdminDto
  events?: DeliveryEventAdminDto[]
  courierNameById?: Map<string, string>
  // Left out means no buttons, as for a dispatcher.
  isAdmin?: boolean
}> = ({ delivery, events, courierNameById, isAdmin = false }) => {
  // useTranslation gives t, which looks a key up in the reader's language. Hooks come before the
  // early return: React needs the same hooks in the same order on every render.
  const { t } = useTranslation()
  // Dates and money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  // An old order can be cancelled with no time on record (spec 0110, AC-1): the card then says only who cancelled.
  const hasRecord = !!delivery.cancelledAt
  if (!hasRecord && delivery.status !== 'CANCELED') return null

  const afterPickup = !!delivery.cancelledFromStatus && PICKED_UP_STATUSES.includes(delivery.cancelledFromStatus)
  const accepted = wasAcceptedWhenCancelled(delivery.cancelledFromStatus)
  const charge = delivery.partnerCharge
  const none = [t('deliveries.cancellation.none')]
  // Each row's value is one or more lines. An older backend sends no lists (undefined): then the two rows say what
  // they said before row 253.
  const moneyRows: Row[] =
    delivery.payments && delivery.charges
      ? [
          {
            label: t('deliveries.cancellation.riderPayments'),
            lines: orNone(paymentLines(delivery.payments, t, f), none),
          },
          {
            label: t('deliveries.cancellation.restaurantCharges'),
            lines:
              delivery.charges.length > 0
                ? [
                    <RestaurantChargeLines
                      key="charges"
                      charges={delivery.charges}
                      partnerId={delivery.partnerId}
                      isAdmin={isAdmin}
                    />,
                  ]
                : none,
          },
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
  const rows: Row[] = [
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

  const whoRow: Row = { label: t('deliveries.cancellation.whoAsked'), lines: [cancelledByText(delivery.cancelledBy, t)] }

  return (
    <DetailCard title={t('deliveries.cancellation.title')}>
      <dl className="grid grid-cols-[min(11rem,40%)_minmax(0,1fr)] gap-x-4 gap-y-2">
        {[whoRow, ...(hasRecord ? rows : [])].map((row) => (
          <React.Fragment key={row.label}>
            <dt className="min-w-0 break-words text-muted-foreground">{row.label}</dt>
            <dd className="font-medium break-words">
              {row.lines.map((line, index) => (
                <div key={index}>{line}</div>
              ))}
            </dd>
          </React.Fragment>
        ))}
      </dl>
      <CardActions>
        {afterPickup ? (
          <RecordFoodOutcomeDialog delivery={delivery} riderName={riderNameOf(delivery, courierNameById)} />
        ) : null}
        {isAdmin ? <CorrectCancellationDialog key={delivery.id} deliveryId={delivery.id} /> : null}
      </CardActions>
    </DetailCard>
  )
}

// One row of the card. A line is words, or a part of the page of its own (the charges, with their buttons).
type Row = { label: string; lines: React.ReactNode[] }

// The lines, or the one "None" line when there are none.
function orNone(lines: string[], none: string[]): string[] {
  return lines.length > 0 ? lines : none
}
