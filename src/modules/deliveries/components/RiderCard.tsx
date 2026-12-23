import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import { DetailList, type DetailListItem, Skeleton } from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { CardActions, DetailCard } from '@/components/details/DetailCard'
import { PhoneLink } from '@/components/details/PhoneLink'
import { isSameAthensDay } from '@/i18n/format'
import { useFormat } from '@/i18n/useFormat'
import { courierName, isErasedRider } from '@/modules/couriers/courierDisplay'
import { AssignCourierCell } from '@/modules/deliveries/components/AssignCourierCell'
import { FinishForRiderDialog } from '@/modules/deliveries/components/FinishForRiderDialog'
import { ReassignCourierDialog } from '@/modules/deliveries/components/ReassignCourierDialog'
import { WithdrawOfferDialog } from '@/modules/deliveries/components/WithdrawOfferDialog'
import { isEnded } from '@/modules/deliveries/utils/deliveryTimes'
import { canFinishForRider } from '@/modules/deliveries/utils/finishForRider'
import { deliveryOffer, isLookingForRider, minutesWaiting, riderNameText } from '@/modules/deliveries/utils/offer'
import { shortId } from '@/utils/shortId'

// The server's 3 s grace plus one 30 s refresh of this page.
const OVERDUE_GRACE_MS = 33_000

// Spec 0100 (AC-11): who has this delivery, or who it is offered to, with everything an admin can do about it. One card
// in every state, so a dialog opened from it outlives a refresh. It names the rider of this one job or offer, never a
// history or a count (value 5), and a phone only while the job runs.
export function RiderCard({ delivery, now }: { delivery: DeliveryAdminDto; now: Date }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // An erased delivery ended months ago: nobody to deliver to, so nothing to do here (spec 0078, AC-5).
  const erased = !!delivery.customerErasedAt

  return (
    <DetailCard title={t('deliveries.rider.title')} data-testid="rider-card">
      {isLookingForRider(delivery) ? <Looking delivery={delivery} now={now} /> : <Holder delivery={delivery} />}
      {erased ? null : (
        <CardActions>
          <AssignCourierCell delivery={delivery} />
          <ReassignCourierDialog delivery={delivery} />
          {/* Spec 0055 (AC-9): only once the rider has the food. */}
          <FinishForRiderDialog delivery={delivery} show={canFinishForRider(delivery.status as string)} />
          {/* Spec 0058 (AC-9): only while an offer is open. */}
          <WithdrawOfferDialog
            deliveryId={delivery.id}
            delivery={delivery}
            show={deliveryOffer(delivery)?.kind === 'offered'}
          />
        </CardActions>
      )}
    </DetailCard>
  )
}

// The open offer (spec 0002, AC-11): who holds it, when it went out and when it ends, or since when nobody has been
// free. Times carry seconds, because an offer may last only 20.
function Looking({ delivery, now }: { delivery: DeliveryAdminDto; now: Date }) {
  const { t } = useTranslation()
  const f = useFormat()
  // Row 255: a time of today alone, an older one with its date (an 8 day old offer read as a time of day).
  const timeOrDate = (value: Date | string) =>
    isSameAthensDay(value, now) ? f.timeSeconds(value) : f.dateTimeSeconds(value)
  const offer = deliveryOffer(delivery)
  if (!offer) return <p>{t('deliveries.offer.lookingForRider')}</p>

  // A deadline already behind `now` while the offer is still open means the expiry did not run
  // (a failed job, a wiped queue): say so, rather than "ends" at a time that has passed.
  // Only after OVERDUE_GRACE_MS, though: the server ends an offer up to 3 s after its deadline and
  // this page refreshes every 30 s, so an offer that ended on time can still look open briefly.
  const overdue =
    delivery.offerExpiresAt != null && delivery.offerExpiresAt.getTime() + OVERDUE_GRACE_MS < now.getTime()

  const items: DetailListItem[] =
    offer.kind === 'offered'
      ? [
          { label: t('deliveries.offerCard.offeredTo'), value: riderNameText(offer.riderName, t) },
          {
            label: t('deliveries.offerCard.offeredAt'),
            value: offer.since
              ? t('deliveries.offerCard.timeAgo', {
                  time: timeOrDate(offer.since),
                  ago: minutesWaiting(offer.since, now, t),
                })
              : null,
          },
          {
            label: overdue ? t('deliveries.offerCard.overdueSince') : t('deliveries.offerCard.offerEnds'),
            value: delivery.offerExpiresAt
              ? timeOrDate(delivery.offerExpiresAt)
              : t('deliveries.offerCard.notOnItsOwn'),
          },
        ]
      : [
          { label: t('deliveries.offerCard.noRiderFreeSince'), value: timeOrDate(offer.since) },
          { label: t('deliveries.offerCard.waiting'), value: minutesWaiting(offer.since, now, t) },
        ]
  return <DetailList items={items} />
}

function Holder({ delivery }: { delivery: DeliveryAdminDto }) {
  const { t } = useTranslation()
  // The delivery itself carries only the rider's id. The page asks for this list already; RTK Query sends it once.
  const { data: couriers, isLoading } = useGetAllCouriersQuery()
  if (!delivery.courierId) return <p className="text-muted-foreground">{t('deliveries.rider.none')}</p>
  if (isLoading) return <Skeleton className="h-5 w-40" />

  const courier = couriers?.find((c) => c.id === delivery.courierId)
  const phone = courier && !isErasedRider(courier) && !isEnded(delivery.status) ? courier.phoneNumber : null
  return (
    <DetailList
      items={[
        {
          label: t('deliveries.rider.name'),
          value: (
            <Link href={`/couriers/${delivery.courierId}`} className="font-medium underline underline-offset-2">
              {courier ? courierName(courier, t) : shortId(delivery.courierId)}
            </Link>
          ),
        },
        ...(phone ? [{ label: t('deliveries.rider.phone'), value: <PhoneLink phone={phone} /> }] : []),
      ]}
    />
  )
}
