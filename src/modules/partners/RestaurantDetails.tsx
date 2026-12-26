import React, { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { PhoneCall, Warning } from '@phosphor-icons/react'
import { useGetPartnerQuery } from '@/api/partnersApi'
import { useGetDeliveriesQuery } from '@/api/deliveriesApi'
import { CardActions, DetailCard } from '@/components/details/DetailCard'
import { DetailColumns, DetailPage } from '@/components/details/DetailPage'
import { PhoneLink } from '@/components/details/PhoneLink'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { Alert, AlertDescription, Badge, Button, DetailList } from '@/admin-web-components'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/i18n/useFormat'
import { formatPickupAddressForDisplay } from '@/utils/partnerPickupAddress'
import type { DeliveryListState } from '@/modules/deliveries/components/DeliveriesListFilters'
import { DeliveryRow } from '@/modules/deliveries/components/DeliveryRow'
import { customerText } from '@/modules/deliveries/utils/customerErased'
import { RotateCredentialsDialog } from './components/RotateCredentialsDialog'
import { MessageButton, NO_LOGIN_REASON } from '@/modules/chat/MessageButton'
import { PartnerAvailabilityCard } from './components/PartnerAvailabilityCard'
import { PartnerAvailabilityHistoryCard } from './components/PartnerAvailabilityHistoryCard'
import { PartnerWaitRecordCard } from './components/PartnerWaitRecordCard'
import { PartnerApiKeyCard } from './components/PartnerApiKeyCard'
import { PartnerWebhookCard } from './components/PartnerWebhookCard'
import { PartnerUnbilledLine } from '@/modules/charges/PartnerUnbilledLine'
import { PartnerCustomersCard } from './components/PartnerCustomersCard'
import { useIsAdmin } from '@/modules/auth/role'
import { isErasedRestaurant, isLoginErased } from './partnerErasure'

// Leaflet needs `window`, so the map loads only in the browser.
const PickupPinMap = dynamic(() => import('./components/PickupPinMap'), {
  ssr: false,
  loading: () => <div className="h-48 w-full animate-pulse rounded-lg bg-muted" />,
})

// How many recent deliveries the page lists (spec 0024, AC-5).
const RECENT_DELIVERIES = 10

// Deliveries change in the courier app and the request app, which invalidate nothing here, so the
// page asks again every 30 s while it is visible, as the courier page does.
const REFRESH_MS = 30_000

// Typed, because `getDeliveries` takes `any`: a misspelt state would otherwise compile.
const ACTIVE: DeliveryListState = 'active'

// A restaurant's page (spec 0024): who it is, what it has going now, its pickup pin, its recent
// deliveries and its saved customers. Every figure is one the backend answers exactly: no client
// side counting, and no money per restaurant (the delivery fee is the customer's, not the store's).
export function RestaurantDetails({ partnerId }: { partnerId: string }) {
  const { goToPartners, goToDeliveryDetails } = useAdminPageNavigator()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Dates in the reader's language, on Athens time.
  const f = useFormat()
  // Spec 0108: the restaurant's login, key, address for updates, customers and charges are an admin's, and a dispatcher's page
  // doesn't ask for them.
  const isAdmin = useIsAdmin()
  const [rotateDialogOpen, setRotateDialogOpen] = useState(false)
  // The Set New Password button, which gets focus back when its dialog closes.
  const passwordButtonRef = useRef<HTMLButtonElement>(null)

  // 0 while the tab is in the background: RTK Query does not poll at 0.
  const pageVisible = usePageVisible()
  const pollingInterval = pageVisible ? REFRESH_MS : 0
  const partnerQuery = useGetPartnerQuery({ id: partnerId }, { skip: !partnerId, refetchOnFocus: true, pollingInterval })
  // `currentData` is the answer for THIS id only, so going back between two restaurants never
  // shows the previous one's name while the next loads.
  const partner = partnerQuery.currentData
  // Opening Set New Password asks for the restaurant again, so a key made seconds ago (in another
  // tab, or by another admin) is warned about before the admin confirms (row 257 review, minor 2).
  // The dialog opens at once; the warning appears as soon as the fresh answer lands.
  const openPasswordDialog = () => {
    // `void`: we do not wait for the answer here (the query's own state carries it), and this says so.
    void partnerQuery.refetch()
    setRotateDialogOpen(true)
  }
  // Both delivery queries wait for the restaurant, so a wrong id asks for nothing more.
  const liveQuery = useGetDeliveriesQuery(
    { partnerId, state: ACTIVE, page: 1, perPage: 1 },
    { skip: !partner, refetchOnFocus: true, pollingInterval },
  )
  const recentQuery = useGetDeliveriesQuery(
    { partnerId, page: 1, perPage: RECENT_DELIVERIES },
    { skip: !partner, refetchOnFocus: true, pollingInterval },
  )

  const frame = {
    list: { label: t('partners.list.title'), href: '/partners', onClick: () => goToPartners() },
    query: partnerQuery,
    failed: t('partners.details.failed'),
    notFound: t('partners.details.notFound'),
  }
  // No id yet means Next.js has not read the URL: still loading, not "not found" (row 91 review).
  if (!partner) return <DetailPage {...frame} title={t('partners.details.title')} />

  const pickup = partner.pickupAddress
  // Row 297: once its name was erased the server refuses every change, so the page offers none.
  const erased = isErasedRestaurant(partner)
  // Its login was erased at its request: nobody can sign in until Enable gives it a new email.
  const loginErased = isLoginErased(partner)
  // A dispatcher isn't told whether it ever had a login; the server refuses the message if not.
  const noLogin = loginErased || (isAdmin && !partner.userId)
  // The server's own count of the restaurant's deliveries that have not ended (AC-3).
  // `currentData`, as for the restaurant: only this restaurant's answer, never the previous one's.
  const liveCount = liveQuery.currentData?.pagination?.totalItems
  const recent = recentQuery.currentData?.data ?? []

  return (
    <DetailPage
      {...frame}
      title={partner.name}
      badge={
        erased || !partner.availability ? null : partner.availability.acceptingOrders && !pickup ? (
          // Row 361: nothing stops it, but with no pickup address it cannot send an order.
          <Badge variant="warning">{t('partners.details.cannotSend')}</Badge>
        ) : partner.availability.acceptingOrders ? (
          <Badge variant="success">{t('partners.details.accepting')}</Badge>
        ) : (
          <Badge variant="warning">{t('partners.details.notAccepting')}</Badge>
        )
      }
      line={t('partners.details.memberSince', { date: f.monthYear(partner.createdAt) })}
      actions={
        erased ? null : (
          <>
            {/* Its chat thread with dispatch (spec 0034, AC-15). With no sign in it could never read a
                    reply, so the button is off and says why. */}
            <MessageButton
              party={{ partnerId: partner.id }}
              name={partner.name}
              disabledReason={noLogin ? NO_LOGIN_REASON : undefined}
            />
            {partner.phoneNumber ? (
              <Button asChild>
                <a href={`tel:${partner.phoneNumber.replace(/\s+/g, '')}`}>
                  <PhoneCall aria-hidden="true" className="mr-2 h-4 w-4" />
                  {t('partners.details.call')}
                </a>
              </Button>
            ) : null}
          </>
        )
      }
    >
      <DetailColumns
        main={
          <>
            <DetailCard
              title={t('partners.details.liveNow')}
              action={
                // Its whole order history, on the deliveries list filtered to it (spec 0017, AC-7).
                <Button variant="outline" size="sm" className="max-md:min-h-12" asChild>
                  <Link href={{ pathname: '/deliveries', query: { partnerId: partner.id } }}>
                    {t('partners.details.seeOrders')}
                  </Link>
                </Button>
              }
            >
              <p className="text-3xl font-semibold tabular-nums" data-testid="live-now-count">
                {liveQuery.isError ? (
                  <span className="text-base font-normal text-destructive">{t('partners.details.couldNotLoad')}</span>
                ) : liveCount === undefined ? (
                  t('common.dash')
                ) : (
                  liveCount
                )}
              </p>
              {/* What this restaurant still owes for this month, linking to its charges (spec 0036, AC-11). */}
              {isAdmin ? <PartnerUnbilledLine partnerId={partner.id} /> : null}
            </DetailCard>
            <DetailCard title={t('partners.details.recentDeliveries')}>
              {recentQuery.isLoading ? (
                <p className="text-muted-foreground">{t('common.loading')}</p>
              ) : recentQuery.isError ? (
                <p className="text-destructive">{t('partners.details.deliveriesFailed')}</p>
              ) : recent.length === 0 ? (
                <p className="text-muted-foreground">{t('partners.details.noDeliveries')}</p>
              ) : (
                <ul>
                  {recent.map((delivery) => (
                    <DeliveryRow
                      key={delivery.id}
                      delivery={delivery}
                      onOpen={goToDeliveryDetails}
                      // The restaurant is this page, so the line under the reference is the customer.
                      subtitle={customerText(delivery, t)}
                      extra={
                        <span className="text-right text-xs text-muted-foreground tabular-nums">
                          {f.dateTime(delivery.createdAt)}
                        </span>
                      }
                    />
                  ))}
                </ul>
              )}
            </DetailCard>
            {/* key: another restaurant's page starts the card afresh (Next keeps it mounted otherwise),
                so a search typed for one restaurant never carries over to the next. */}
            {isAdmin ? (
              <PartnerCustomersCard key={partner.id} partnerId={partner.id} restaurantName={partner.name} />
            ) : null}
            <DetailCard title={t('partners.details.pickupAndContact')}>
              {pickup ? (
                <PickupPinMap latitude={pickup.latitude} longitude={pickup.longitude} />
              ) : (
                <Alert variant="warning">
                  <Warning aria-hidden="true" className="h-4 w-4" />
                  <AlertDescription>{t('partners.details.noPickupAlert')}</AlertDescription>
                </Alert>
              )}
              {/* DetailList shows an em dash for a missing value. */}
              <DetailList
                items={[
                  {
                    label: t('partners.details.pickupAddress'),
                    value: pickup ? formatPickupAddressForDisplay(pickup) : null,
                  },
                  {
                    label: t('partners.details.pin'),
                    value: pickup ? `${pickup.latitude}, ${pickup.longitude}` : null,
                    mono: true,
                  },
                  {
                    label: t('partners.details.phone'),
                    value: partner.phoneNumber ? <PhoneLink phone={partner.phoneNumber} /> : null,
                  },
                  ...(isAdmin
                    ? [
                        { label: t('partners.details.signInEmail'), value: partner.email, mono: true },
                        {
                          label: t('partners.details.statusUpdates'),
                          value: partner.webhookUrl || t('partners.details.noWebhook'),
                          mono: !!partner.webhookUrl,
                        },
                      ]
                    : []),
                ]}
              />
              {erased || !isAdmin ? null : (
                <CardActions>
                  <Button asChild variant="outline">
                    {/* The Edit page gives the keyboard's place back to this id. */}
                    <Link id="edit-restaurant" href={`/partners/${partner.id}/edit`}>
                      {t('partners.details.editDetails')}
                    </Link>
                  </Button>
                  {/* A password before the email would be cleared when the email is given. */}
                  {loginErased ? null : (
                    <Button ref={passwordButtonRef} type="button" variant="outline" onClick={openPasswordDialog}>
                      {t('partners.details.setNewPassword')}
                    </Button>
                  )}
                </CardActions>
              )}
            </DetailCard>
            {/* How long riders wait, how often it runs late, and the real prep time (spec 0030). */}
            {isAdmin ? (
              <PartnerWaitRecordCard partnerId={partner.id} partnerName={partner.name} erased={erased} />
            ) : null}
          </>
        }
        side={
          <>
            {/* Busy mode, pause, disable (spec 0029). */}
            <PartnerAvailabilityCard partner={partner} />
            {/* Whether the restaurant has an API key and since when; an admin makes or removes it (spec 0037). */}
            {/* key: another restaurant's page starts the card afresh, so a key shown for one restaurant can
                never appear under the next one's name (Fable review, minor 3). */}
            {isAdmin ? <PartnerApiKeyCard key={`api-key-${partner.id}`} partner={partner} /> : null}
            {/* Messages to the restaurant's own system: signing, the last delivered, given up ones (spec 0079). Its own
                key, so a secret shown for one restaurant never appears under the next one's name. */}
            {isAdmin ? <PartnerWebhookCard key={`webhook-${partner.id}`} partner={partner} /> : null}
            <PartnerAvailabilityHistoryCard partnerId={partner.id} />
          </>
        }
      />
      <RotateCredentialsDialog
        key={`password-${partner.id}`}
        open={rotateDialogOpen}
        onOpenChange={setRotateDialogOpen}
        partnerId={partner.id}
        partnerName={partner.name}
        returnFocusTo={passwordButtonRef}
        // Same test as the API key card's: a key exists when it has a date (spec 0037, row 257).
        hasApiKey={partner.apiKeyCreatedAt != null}
      />
    </DetailPage>
  )
}
