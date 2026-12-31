import { useGetCouriersQuery } from '@/api/couriersApi'
import { boxSizeText } from '@/utils/boxSize'
import { legText } from '@/utils/legs'
import { useGetDeliveriesQuery } from '@/api/deliveriesApi'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { useNow } from '@/hooks/useNow'
import { usePageVisible } from '@/hooks/usePageVisible'
import { AssignCourierCell } from '@/modules/deliveries/components/AssignCourierCell'
import { DispatchStoppedLine } from '@/modules/dispatch-stop/DispatchStoppedLine'
import {
  DeliveriesListFilters,
  type DeliveryListState,
} from '@/modules/deliveries/components/DeliveriesListFilters'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { DEFAULT_PAGE_SIZE, useListPage, useListPager, useListSearch } from '@/components/lists/useListPage'
import { deliveryOffer, isLookingForRider } from '@/modules/deliveries/utils/offer'
import { customerText } from '@/modules/deliveries/utils/customerErased'
import { OfferSummary } from '@/modules/deliveries/components/OfferSummary'
import { Button, DataTable, StatusBadge, type DataTableColumn } from '../../admin-web-components'
import { DeliveryAdminDto } from '../../backend-admin-sdk'
import { shownReference } from '@/utils/orderReference'
import { shortId } from '@/utils/shortId'
import { useFormat } from '@/i18n/useFormat'
import type { ReactElement } from 'react'
import type { NextPageWithLayout } from '@/pages/_app'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { useGetPartnersQuery } from '@/api/partnersApi'
import { restaurantCell, restaurantOptions } from '@/modules/deliveries/utils/restaurantNames'

function CourierResolvedName({
  courierId,
  nameById,
}: {
  courierId: string
  nameById: Map<string, string>
}) {
  const name = nameById.get(courierId)
  if (name) {
    return <span className="break-words">{name}</span>
  }
  return <span className="break-all font-mono text-xs text-muted-foreground">{courierId}</span>
}

// The columns hidden until "More columns" is pressed (row 256). The key ones (order, status,
// restaurant, rider, time and the buttons) always show, and fit a 1280 or 820 px wide window.
const MORE_COLUMNS = ['boxSize', 'deliverTo', 'price']

// How often the Offer column is refreshed, in milliseconds.
const OFFER_REFRESH_MS = 30_000

const OrdersPage: NextPageWithLayout = () => {
  const { goToDeliveryDetails } = useAdminPageNavigator()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  // Which deliveries to show and the search text, both sent to the backend (row 96).
  const [listState, setListState] = useState<DeliveryListState>('all')
  const { text, setText, search, clear: clearSearch } = useListSearch()
  // One restaurant's whole history (spec 0017, AC-7), the only filter kept in the URL (?partnerId=), so a
  // restaurant's page can link here. The list follows the URL (a link, Back, or the Deliveries link in the
  // menu, which drops it); the select writes the URL without a reload. The list waits for the router to
  // know the query, so a link never flashes the unfiltered list first.
  // The URL is the one place the filter lives, so the list never asks without it first.
  const router = useRouter()
  const partnerId = typeof router.query.partnerId === 'string' ? router.query.partnerId : ''
  // Any filter that changes, the restaurant in the address too, starts again from the first page.
  const list = useListPage(JSON.stringify([listState, search, partnerId]), DEFAULT_PAGE_SIZE)
  const changePartner = (next: string) => {
    const query = { ...router.query }
    if (next) query.partnerId = next
    else delete query.partnerId
    void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true })
  }
  const { data: partnersPayload } = useGetPartnersQuery({ page: 1, perPage: 500 })
  // One label per restaurant account, shared by the select and the Restaurant column, so the
  // filter offers exactly the names the column shows (row 256).
  const restaurants = useMemo(
    () => restaurantOptions(partnersPayload?.data ?? [], t('deliveries.list.noName')),
    [partnersPayload?.data, t],
  )
  const restaurantById = useMemo(
    () => new Map(restaurants.map((restaurant) => [restaurant.id, restaurant])),
    [restaurants],
  )
  // Size, Deliver to and Price are hidden until asked for (row 256), so the key columns fit a
  // laptop or tablet pane; every one of them is also on the delivery's own page.
  const [showMoreColumns, setShowMoreColumns] = useState(false)

  // The Offer column changes on its own (an offer expires, moves to the next rider, a rider
  // comes free), so the list asks the backend again every 30 s; `pollingInterval` is RTK
  // Query's built in timer for that. `now` ages the minutes shown between two fetches.
  const pageVisible = usePageVisible()
  const getOrdersResponse = useGetDeliveriesQuery(
    {
      state: listState,
      search,
      partnerId: partnerId || undefined,
      page: list.page,
      perPage: list.perPage,
    },
    // 0 while the tab is in the background: RTK Query does not poll at 0. `skip` until the URL is read.
    { refetchOnFocus: true, pollingInterval: pageVisible ? OFFER_REFRESH_MS : 0, skip: !router.isReady },
  )
  // `currentData`: only the answer to these very filters, never the rows of the ones before.
  const orders = getOrdersResponse.currentData
  const pager = useListPager(list, orders?.pagination?.totalItems)
  const now = useNow(OFFER_REFRESH_MS)

  const { data: couriersPayload } = useGetCouriersQuery({ page: 1, perPage: 500 })

  const courierNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of couriersPayload?.data ?? []) {
      const label = `${c.firstName} ${c.lastName}`.trim()
      map.set(c.id, label || c.id)
    }
    return map
  }, [couriersPayload?.data])

  // The board's columns (spec 0011, AC-1).
  const columns: DataTableColumn<DeliveryAdminDto>[] = [
    {
      id: 'order',
      head: t('deliveries.list.order'),
      cell: (d) => {
        // Spec 0046 (AC-6): one leg of an order sent as several deliveries.
        const leg = legText(d, t)
        const reference = shownReference(d.orderReference)
        return (
          <div className="flex flex-col">
            {/* A long reference without spaces breaks, instead of pushing the other columns off the screen. */}
            {reference ? (
              <span className="min-w-[6rem] font-medium [overflow-wrap:anywhere] md:max-w-[12rem]">{reference}</span>
            ) : null}
            {leg ? <span className="text-xs font-medium">{leg}</span> : null}
            {/* The last characters of the id, enough to tell deliveries apart; the full id on hover. It is the order's
                main name when the restaurant gave no number of its own. */}
            <span
              className={reference ? 'font-mono text-xs font-normal text-muted-foreground' : 'font-mono font-medium'}
              title={d.id}
            >
              {shortId(d.id)}
            </span>
          </div>
        )
      },
    },
    {
      id: 'status',
      head: t('deliveries.list.status'),
      cell: (d) => <StatusBadge status={d.status} />,
    },
    {
      id: 'restaurant',
      head: t('deliveries.list.restaurant'),
      isEmpty: (d) => {
        const { account, pickup } = restaurantCell(d, restaurantById)
        return !account && !pickup
      },
      cell: (d) => {
        // The restaurant account (what the Restaurant filter picks), and under it the pickup
        // name the restaurant typed, when that says something else (row 256).
        const { account, pickup } = restaurantCell(d, restaurantById)
        return (
          <div className="flex flex-col">
            <span>{account ?? pickup ?? '—'}</span>
            {account && pickup ? <span className="text-xs text-muted-foreground">{pickup}</span> : null}
          </div>
        )
      },
    },
    {
      // Spec 0043 (AC-8): the box size and its units, "assumed" when the restaurant sent none.
      // One of the columns behind "More columns" (row 256).
      id: 'boxSize',
      head: t('deliveries.list.size'),
      isEmpty: (d) => !boxSizeText(d, t),
      cell: (d) => boxSizeText(d, t) ?? '—',
    },
    {
      id: 'deliverTo',
      head: t('deliveries.list.deliverTo'),
      isEmpty: (d) => customerText(d, t) === t('common.dash'),
      cell: (d) => customerText(d, t),
    },
    {
      // The rider who accepted; while the delivery is offered, who holds the offer and for how
      // long (spec 0002, AC-11); a dash when neither.
      id: 'courier',
      head: t('deliveries.list.courier'),
      isEmpty: (d) => !d.courierId && !isLookingForRider(d),
      cell: (d) => {
        if (d.courierId) return <CourierResolvedName courierId={d.courierId} nameById={courierNameById} />
        if (!isLookingForRider(d)) return <span className="text-muted-foreground">—</span>
        // The offer's own words, or "Looking for a rider" before the first offer goes out.
        return deliveryOffer(d) ? <OfferSummary delivery={d} now={now} /> : <span>{t('deliveries.offer.lookingForRider')}</span>
      },
    },
    {
      // When the restaurant asked for the delivery (row 256): the time, and the day under it,
      // in Athens time like every time on this dashboard.
      id: 'created',
      head: t('deliveries.list.requested'),
      cell: (d) => (
        <div className="flex flex-col whitespace-nowrap tabular-nums">
          <span>{f.time(d.createdAt)}</span>
          <span className="text-xs text-muted-foreground">{f.date(d.createdAt)}</span>
        </div>
      ),
    },
    {
      id: 'price',
      head: t('deliveries.list.price'),
      numeric: true,
      // No price before the first offer.
      isEmpty: (d) => d.totalCost == null,
      cell: (d) => f.money(d.totalCost, d.currencyCode),
    },
    {
      // "Assign courier" while the delivery waits for a rider; "Open" always, so the delivery can
      // be opened from the keyboard too (the row click is mouse only). From 768 to 1279 px the two
      // buttons stand one under the other, so the row fits.
      id: 'action',
      head: t('deliveries.list.action'),
      actions: true,
      cell: (d) => (
        <div className="flex items-center gap-2 md:max-xl:flex-col md:max-xl:items-end xl:justify-end">
          {isLookingForRider(d) ? <AssignCourierCell delivery={d} /> : null}
          <Button type="button" variant="outline" size="sm" onClick={() => goToDeliveryDetails(d.id)}>
            {t('common.open')}
          </Button>
        </div>
      ),
    },
  ]
  // The columns shown: every one, or the key ones only (row 256).
  const shownColumns = columns.filter((column) => showMoreColumns || !MORE_COLUMNS.includes(column.id))

  const filtered = listState !== 'all' || !!search || !!partnerId
  const clearFilters = () => {
    setListState('all')
    clearSearch()
    if (partnerId) changePartner('')
  }

  return (
    <>
      {/* "Deliveries", not "Orders": the co-op's word for the thing a courier moves. */}
      <PageHeader title={t('deliveries.list.title')} />

      {/* Stop dispatch for heat or a storm, and see when it restarts (spec 0014). */}
      <DispatchStoppedLine />

      <DeliveriesListFilters
        state={listState}
        onStateChange={setListState}
        text={text}
        onTextChange={setText}
        partnerId={partnerId}
        restaurants={restaurants}
        onPartnerChange={changePartner}
      />

      {/* A toggle button: its words stay the same, and aria-pressed (with the filled look) says
          whether the extra columns are showing; pressed takes the ink fill, as every selected toggle here does (DESIGN.md). */}
      <div className="mb-2 flex justify-end">
        <Button
          type="button"
          variant={showMoreColumns ? 'default' : 'outline'}
          size="sm"
          aria-pressed={showMoreColumns}
          onClick={() => setShowMoreColumns((shown) => !shown)}
        >
          {t('deliveries.list.moreColumns')}
        </Button>
      </div>

      <ListBody
        query={getOrdersResponse}
        label={t('deliveries.list.title')}
        isEmpty={orders?.data.length === 0}
        empty={t('deliveries.list.empty')}
        failed={t('deliveries.list.loadFailed')}
        onClearFilters={filtered ? clearFilters : undefined}
      >
        <DataTable
          label={t('deliveries.list.title')}
          columns={shownColumns}
          data={orders?.data ?? []}
          rowKey={(order) => order.id}
          onRowClick={(order) => goToDeliveryDetails(order.id)}
        />
      </ListBody>
      <ListPager pager={pager} />
    </>
  )
}

OrdersPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default OrdersPage
