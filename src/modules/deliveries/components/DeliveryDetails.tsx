import React from 'react'
import Link from 'next/link'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { boxSizeText } from '@/utils/boxSize'
import { legText } from '@/utils/legs'
import { StackedOrderCard } from '@/modules/deliveries/components/StackedOrderCard'
import { OrderLegsCard } from '@/modules/deliveries/components/OrderLegsCard'
import { OfferReasonsCard } from '@/modules/deliveries/components/OfferReasonsCard'
import { useGetDeliveryEventsQuery, useGetDeliveryQuery } from '@/api/deliveriesApi'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import { useNow } from '@/hooks/useNow'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { CancelDeliveryDialog } from '@/modules/deliveries/components/CancelDeliveryDialog'
import { CancellationCard } from '@/modules/deliveries/components/CancellationCard'
import { WaitChargesCard } from '@/modules/deliveries/components/WaitChargesCard'
import { DeliveryEventTimeline } from '@/modules/deliveries/components/DeliveryEventTimeline'
import { DeliveryIssues } from '@/modules/deliveries/components/DeliveryIssues'
import { DeliveryRemovalRequests } from '@/modules/deliveries/components/DeliveryRemovalRequests'
import { ProductReportsCard } from '@/modules/product-reports/ProductReportsCard'
import { DeliveryComplaintsCard } from '@/modules/complaints/DeliveryComplaintsCard'
import { FileComplaintCard } from '@/modules/complaints/FileComplaintCard'
import { useIsAdmin } from '@/modules/auth/role'
import { DeliveryWebhookMessagesCard } from '@/modules/deliveries/components/DeliveryWebhookMessagesCard'
import { customerText } from '@/modules/deliveries/utils/customerErased'
import { optionalDateTime } from '@/modules/deliveries/utils/optionalDate'
import {
  dropoffTimeLine,
  estimateShown,
  pickupTimeLine,
  stepReached,
  type TimeLine,
} from '@/modules/deliveries/utils/deliveryTimes'
import { type Formats, useFormat } from '@/i18n/useFormat'
import { enumLabel } from '@/i18n/enumLabel'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Card,
  DetailList,
  type DetailListItem,
  StatusBadge,
} from '../../../admin-web-components'
import type { DeliveryAdminDto } from '../../../backend-admin-sdk'
import { EnumDeliveryEventType } from '../../../shared-types'
import { adminEventsForStatus } from '@/modules/deliveries/utils/adminEvents'
import { shownReference } from '@/utils/orderReference'
import { shortId } from '@/utils/shortId'
import { DetailCard } from '@/components/details/DetailCard'
import { DetailColumn, DetailPage } from '@/components/details/DetailPage'
import { PhoneLink } from '@/components/details/PhoneLink'
import { courierName } from '@/modules/couriers/courierDisplay'
import { ChangeStatusMenu } from '@/modules/deliveries/components/ChangeStatusMenu'
import { RiderCard } from '@/modules/deliveries/components/RiderCard'

function displayText(value: string | object | null | undefined): string {
  if (value == null || value === '') return '—'
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

function OrderItemsSection({ items }: { items: DeliveryAdminDto['orderItems'] }) {
  // useTranslation gives t, which looks a key up in the reader's language. Called before the early
  // return: React needs the same hooks in the same order on every render.
  const { t } = useTranslation()
  if (!items?.length) return null
  return (
    <div className="space-y-2 border-t pt-6">
      <h3 className="text-sm font-medium">{t('deliveries.details.orderItems')}</h3>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        {items.map((item, i) => {
          const row = item as Record<string, unknown>
          const name = typeof row.name === 'string' ? row.name : t('deliveries.details.item', { number: i + 1 })
          const qty = typeof row.quantity === 'number' ? row.quantity : null
          const size = typeof row.size === 'string' ? row.size : null
          // A size a restaurant's own system typed as free text has no words here, so it shows as typed.
          const sizeWords = size ? t(`deliveries.boxSize.${size}`, { defaultValue: size }) : null
          return (
            <li key={i}>
              {name}
              {qty != null ? ` × ${qty}` : ''}
              {sizeWords ? ` (${sizeWords})` : ''}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// How this delivery's price and the rider's pay were built (spec 0001), so members can audit
// it without reading the database. The base and distance fees come from the delivery's quote;
// the rest is written when the delivery is first offered to a rider. The last line is what the
// customer pays: delivery is charged to the customer, never billed through the restaurant.
function PriceBreakdownCard({ delivery }: { delivery: DeliveryAdminDto }) {
  const { t } = useTranslation()
  // Money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  const money = (amount: number | null | undefined) => f.money(amount, delivery.currencyCode)
  const feeLabel =
    delivery.feePercentage != null
      ? t('deliveries.price.coopFeePercent', { percent: f.number(delivery.feePercentage) })
      : t('deliveries.price.coopFee')
  const notOfferedYet = delivery.totalCompensation == null
  // Spec 0112: 0 or null on an order priced without the harsh weather supplement.
  const weatherFee = delivery.weatherFee ?? 0

  return (
    <DetailCard title={t('deliveries.price.title')}>
      <DetailList
        items={[
          { label: t('deliveries.price.baseFee'), value: money(delivery.baseFee) },
          { label: t('deliveries.price.distanceFee'), value: money(delivery.distanceFee) },
          ...(weatherFee > 0
            ? [
                {
                  label: t('deliveries.price.weatherFee', { percent: f.number(delivery.weatherPercent) }),
                  value: money(weatherFee),
                },
              ]
            : []),
          {
            label: t(weatherFee > 0 ? 'deliveries.price.riderGetsWithWeather' : 'deliveries.price.riderGets'),
            value: money(delivery.totalCompensation),
          },
          { label: feeLabel, value: money(delivery.fee) },
          { label: t('deliveries.price.customerPays'), value: money(delivery.totalCost) },
          { label: t('deliveries.price.currency'), value: delivery.currencyCode },
        ]}
      />
      {notOfferedYet ? <p className="text-muted-foreground">{t('deliveries.price.notOfferedYet')}</p> : null}
    </DetailCard>
  )
}

type DeliveryDetailsProps = {
  deliveryId: string
}

// A card holding one DetailList.
function FactsCard({ title, items }: { title: string; items: DetailListItem[] }) {
  return (
    <DetailCard title={title}>
      <DetailList items={items} />
    </DetailCard>
  )
}

// Takes `t` so "Yes" and "No" are the reader's language.
const yesNo = (value: boolean, t: TFunction) => (value ? t('common.yes') : t('common.no'))
const joined = (list: string[], separator = ', ') => (list.length ? list.join(separator) : null)

// Row 242: a time line as a DetailList item under its own name, or nothing while it cannot be named.
// Takes `t` and `f` so the label and the date are in the reader's language.
const timeItems = (line: TimeLine | null, t: TFunction, f: Formats): DetailListItem[] =>
  line ? [{ label: t(`deliveries.details.${line.labelKey}`), value: optionalDateTime(f, line.value) }] : []

// A delivery's page in the redesign (spec 0011): breadcrumb, title, status and actions; on the
// left what is happening and what happened, on the right the facts. Everything the old page
// showed is still here (AC-3).
export function DeliveryDetails(props: DeliveryDetailsProps) {
  const { goToDeliveries } = useAdminPageNavigator()
  const isAdmin = useIsAdmin()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Dates and money in the reader's language, on Athens time (spec 0054, AC-3).
  const f = useFormat()

  // Asked again every 30 s, like the list, because an offer can now end or move on its own.
  // Paused while the tab is in the background: 0 means no polling.
  const pageVisible = usePageVisible()
  const getDeliveryResponse = useGetDeliveryQuery(
    { id: props.deliveryId },
    { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 },
  )
  // `currentData` is the answer for THIS id only. `data` keeps the previous delivery while the next
  // one loads, so after a click on another leg its Assign, Reassign, Cancel and status buttons would
  // act on the previous leg (agy's review of row 10). A poll of the same id keeps `currentData`.
  const delivery = getDeliveryResponse.currentData
  // Row 242: unless the status proves a pickup, the events say whether the food was picked up (a
  // reassign after pickup goes back to ASSIGNING_COURIER), which names the pickup time. The same request and 30 s poll as the timeline below, so RTK Query sends it
  // once for both. `currentData` for the same reason as the delivery: never another id's events.
  // `isError` too: if the read fails, the times are shown under neutral labels instead of hidden.
  const { currentData: events, isError } = useGetDeliveryEventsQuery(
    { deliveryId: props.deliveryId },
    { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 },
  )
  // Only when there never was an answer: a failed refresh leaves the events on screen, and they still say it.
  const eventsFailed = isError && events === undefined
  const now = useNow(30_000)
  // Every rider's name by id, so the event timeline can say who an offer went to.
  const { data: couriers = [] } = useGetAllCouriersQuery()
  // useMemo keeps the same Map between renders until the courier list itself changes.
  const courierNameById = React.useMemo(() => new Map(couriers.map((c) => [c.id, courierName(c, t)])), [couriers, t])

  const frame = {
    list: { label: t('deliveries.list.title'), href: '/deliveries', onClick: () => goToDeliveries() },
    query: getDeliveryResponse,
    failed: t('deliveries.details.loadFailed'),
    notFound: t('deliveries.details.notFound'),
  }
  if (!delivery) return <DetailPage {...frame} title={t('deliveries.details.pageTitle')} />

  const allowedEvents = adminEventsForStatus(delivery.status, delivery)
  // A cancel has its own button and dialog, which asks who asked for it (spec 0015, AC-5).
  const canCancel = allowedEvents.includes(EnumDeliveryEventType.CANCELED)
  const possibleEvents = allowedEvents.filter((eventType) => eventType !== EnumDeliveryEventType.CANCELED)
  // The order reference and the end of the id: the legs of one order share a reference (locked
  // design: N legs, one orderReference), so the id is what tells them apart (row 88 review).
  // Row 242: each time named for what it holds now (the backend reuses the ready fields for the
  // pickup and delivered moments; see utils/deliveryTimes.ts).
  const pickupTime = pickupTimeLine(
    delivery.pickupReadyAt,
    stepReached('PICKED_UP', delivery.status, events),
    eventsFailed,
  )
  const dropoffTime = dropoffTimeLine(
    delivery.dropoffReadyAt,
    stepReached('DROPPED_OFF', delivery.status, events),
    eventsFailed,
  )
  // Spec 0078 (AC-5): the customer's fields are empty, and one line per card says so instead of a dash for each,
  // which would read as "none was given".
  const erased = !!delivery.customerErasedAt
  const erasedItem = (labelKey: string): DetailListItem[] =>
    erased ? [{ label: t(`deliveries.details.${labelKey}`), value: t('deliveries.customerErased') }] : []
  const whileHeld = (items: DetailListItem[]): DetailListItem[] => (erased ? [] : items)
  // The restaurant's own page; the bare name when an old delivery has no restaurant to open.
  const restaurantLink =
    delivery.partnerId && delivery.pickupBusinessName ? (
      <Link href={`/partners/${delivery.partnerId}`} className="underline underline-offset-2">
        {delivery.pickupBusinessName}
      </Link>
    ) : (
      delivery.pickupBusinessName
    )
  const phoneLink = (phone: string | null | undefined) => (phone ? <PhoneLink phone={phone} /> : null)
  const reference = shownReference(delivery.orderReference)
  const title = reference
    ? t('deliveries.details.titleWithReference', { reference, id: shortId(delivery.id) })
    : t('deliveries.details.title', { id: shortId(delivery.id) })

  return (
    <DetailPage
      {...frame}
      title={title}
      badge={<StatusBadge status={delivery.status} />}
      // "Leg 2 of 3 · Created …": the legs of one order share the title's reference. No leg for a single delivery.
      line={[legText(delivery, t), t('deliveries.details.created', { date: f.dateTime(delivery.createdAt) })]
        .filter(Boolean)
        .join(' · ')}
      // Spec 0078 (AC-5): no action on an erased delivery. It ended months ago and there is nobody left to deliver to.
      actions={
        erased ? null : (
          <>
            {/* key: another delivery starts them afresh, so a question open for one is never answered for the next. */}
            <ChangeStatusMenu
              key={`status-${delivery.id}`}
              delivery={delivery}
              events={possibleEvents}
              riderName={(id) => courierNameById.get(id) ?? shortId(id)}
            />
            <CancelDeliveryDialog key={`cancel-${delivery.id}`} delivery={delivery} show={canCancel} />
          </>
        )
      }
    >
      {/* Three columns from 1440 px. From 1024 px the first two stand one under the other, beside the history. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-4 min-[1440px]:grid-cols-2">
          <DetailColumn>
            <RiderCard key={delivery.id} delivery={delivery} now={now} />
            {/* Spec 0081 (AC-12): events that could not be read are not passed, so the card names nobody. */}
            <CancellationCard
              delivery={delivery}
              events={events}
              courierNameById={courierNameById}
              isAdmin={isAdmin}
            />
            <FactsCard
              title={t('deliveries.details.pickup')}
              items={[
                { label: t('deliveries.details.business'), value: restaurantLink },
                // Row 364: where the rider collects and delivers, in words. The ids stay in the technical part below.
                { label: t('deliveries.details.address'), value: delivery.pickupAddress },
                { label: t('deliveries.details.name'), value: delivery.pickupName },
                { label: t('deliveries.details.phone'), value: phoneLink(delivery.pickupPhoneNumber) },
                ...timeItems(pickupTime, t, f),
                { label: t('deliveries.details.deadline'), value: optionalDateTime(f, delivery.pickupDeadlineAt) },
                ...erasedItem('notes'),
                ...whileHeld([
                  { label: t('deliveries.details.notes'), value: delivery.pickupNotes },
                  { label: t('deliveries.details.verification'), value: displayText(delivery.pickupVerification) },
                ]),
              ]}
            />
            <FactsCard
              title={t('deliveries.details.dropoff')}
              items={[
                ...erasedItem('customer'),
                ...whileHeld([
                  // Row 285: the one place on this page that names the customer. The server sends the name and phone as
                  // the drop off's.
                  { label: t('deliveries.details.customer'), value: customerText(delivery, t) },
                  { label: t('deliveries.details.address'), value: delivery.dropoffAddress },
                  { label: t('deliveries.details.business'), value: displayText(delivery.dropoffBusinessName) },
                  { label: t('deliveries.details.customerPhone'), value: phoneLink(delivery.dropoffPhoneNumber) },
                  // Row 99: their own fields, not only inside the composed note.
                  { label: t('deliveries.details.floor'), value: displayText(delivery.dropoffFloor) },
                  { label: t('deliveries.details.doorbell'), value: displayText(delivery.dropoffDoorbell) },
                ]),
                // Row 242: the current estimate (the backend moves it with a delay and the pickup), shown only while
                // the delivery is under way. A spread of an empty list adds no line.
                ...(estimateShown(delivery.status)
                  ? [{ label: t('deliveries.details.etaAtOrder'), value: optionalDateTime(f, delivery.dropoffEta) }]
                  : []),
                ...timeItems(dropoffTime, t, f),
                { label: t('deliveries.details.deadline'), value: optionalDateTime(f, delivery.dropoffDeadlineAt) },
                ...whileHeld([
                  { label: t('deliveries.details.notes'), value: delivery.dropoffNotes },
                  { label: t('deliveries.details.sellerNotes'), value: delivery.dropoffSellerNotes },
                  { label: t('deliveries.details.verification'), value: displayText(delivery.dropoffVerification) },
                ]),
                {
                  label: t('deliveries.details.whenDelivered'),
                  value: enumLabel(t, 'deliverableAction', delivery.deliverableAction),
                },
                {
                  label: t('deliveries.details.whenUndeliverable'),
                  value: enumLabel(t, 'undeliverableAction', delivery.undeliverableAction),
                },
                ...whileHeld([
                  { label: t('deliveries.details.undeliverableReason'), value: delivery.undeliverableReason },
                ]),
              ]}
            />
            <DetailCard title={t('deliveries.details.order')}>
              <DetailList
                items={[
                  { label: t('deliveries.details.orderReference'), value: reference },
                  // Spec 0046 (AC-6): which leg of a multi leg order this is.
                  { label: t('deliveries.details.leg'), value: legText(delivery, t) },
                  // Spec 0043 (AC-8): "Medium, 50 units", with "assumed" when no size was sent.
                  { label: t('deliveries.details.boxSize'), value: boxSizeText(delivery, t) },
                  ...erasedItem('customer'),
                  {
                    label: t('deliveries.details.orderTotal'),
                    value: f.money(delivery.orderTotalValue, delivery.currencyCode),
                  },
                  { label: t('deliveries.details.tips'), value: f.money(delivery.tips, delivery.currencyCode) },
                  ...whileHeld([
                    { label: t('deliveries.details.customerNotes'), value: joined(delivery.customerNotes, '\n') },
                  ]),
                  { label: t('deliveries.details.deliveryTypes'), value: joined(delivery.deliveryTypes) },
                  { label: t('deliveries.details.pickupTypes'), value: joined(delivery.pickupTypes) },
                  {
                    label: t('deliveries.details.signatureRequired'),
                    value: yesNo(delivery.requiresDropoffSignature, t),
                  },
                  { label: t('deliveries.details.idCheckRequired'), value: yesNo(delivery.requiresId, t) },
                ]}
              />
              <OrderItemsSection items={delivery.orderItems} />
            </DetailCard>
            {/* Spec 0046 (AC-6, cross check 5): the order's other legs and any never sent. */}
            {delivery.legCount && delivery.orderLegs?.length ? (
              <OrderLegsCard
                deliveryId={delivery.id}
                legCount={delivery.legCount}
                legs={delivery.orderLegs}
                missingLegNumbers={delivery.missingLegNumbers ?? []}
              />
            ) : null}
            {/* Spec 0048 (AC-12): the other order of a stack and the order of its stops; row 81: an add on too,
              open (no group yet) or accepted (it joins its job's pair). */}
            {delivery.offerGroupId || delivery.addOn ? (
              <StackedOrderCard
                deliveryId={delivery.id}
                stackStops={delivery.stackStops}
                offerReasons={delivery.offerReasons}
                addOnExtraKm={delivery.addOnExtraKm}
                addOnExtraMinutes={delivery.addOnExtraMinutes}
                addOn={delivery.addOn}
              />
            ) : null}
            <PriceBreakdownCard delivery={delivery} />
          </DetailColumn>

          <DetailColumn>
            <WaitChargesCard delivery={delivery} />
            {/* Spec 0044 (AC-8): why each offer went to its rider. */}
            <OfferReasonsCard reasons={delivery.offerReasons} courierNameById={courierNameById} />
            <ProductReportsCard deliveryId={delivery.id} canAdd={!erased} />
            {/* Row 413: the complaints already filed about this order. Admins only: a dispatcher's page never asks. */}
            {isAdmin ? <DeliveryComplaintsCard deliveryId={delivery.id} /> : null}
            {/* Spec 0052 (AC-3): file a complaint about the rider for someone who phoned in. */}
            <FileComplaintCard deliveryId={delivery.id} />
            <DeliveryIssues deliveryId={delivery.id} />
            <DeliveryRemovalRequests deliveryId={delivery.id} />
            {/* Spec 0079 (AC-12): what the restaurant's own system was told, and whether it got it. Admins only. */}
            {isAdmin ? <DeliveryWebhookMessagesCard deliveryId={delivery.id} /> : null}
            <Card className="px-5 py-1">
              <Accordion type="single" collapsible>
                <AccordionItem value="technical">
                  <AccordionTrigger>{t('deliveries.technical.title')}</AccordionTrigger>
                  <AccordionContent>
                    <DetailList
                      items={[
                        { label: t('deliveries.technical.deliveryId'), value: delivery.id, mono: true },
                        { label: t('deliveries.technical.quoteId'), value: delivery.deliveryQuoteId, mono: true },
                        { label: t('deliveries.technical.partnerId'), value: delivery.partnerId, mono: true },
                        { label: t('deliveries.technical.courierId'), value: delivery.courierId, mono: true },
                        {
                          label: t('deliveries.technical.matchedCourierId'),
                          value: delivery.matchedCourierId,
                          mono: true,
                        },
                        {
                          label: t('deliveries.technical.pickupLocationId'),
                          value: delivery.pickupLocationId,
                          mono: true,
                        },
                        {
                          label: t('deliveries.technical.dropoffLocationId'),
                          value: delivery.dropoffLocationId,
                          mono: true,
                        },
                        { label: t('deliveries.technical.externalId'), value: delivery.externalId, mono: true },
                        {
                          label: t('deliveries.technical.externalStoreId'),
                          value: delivery.externalStoreId,
                          mono: true,
                        },
                        { label: t('deliveries.technical.idempotencyKey'), value: delivery.idempotencyKey, mono: true },
                      ]}
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </Card>
          </DetailColumn>
        </div>

        <DetailColumn>
          <DeliveryEventTimeline
            deliveryId={delivery.id}
            courierNameById={courierNameById}
            restaurant={{ id: delivery.partnerId, name: delivery.pickupBusinessName }}
          />
        </DetailColumn>
      </div>
    </DetailPage>
  )
}
