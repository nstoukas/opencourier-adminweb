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
import { DispatchPanel } from '@/modules/dispatch-stop/DispatchPanel'
import {
  DeliveriesListFilters,
  type DeliveryListState,
} from '@/modules/deliveries/components/DeliveriesListFilters'
import { deliveryOffer, isLookingForRider } from '@/modules/deliveries/utils/offer'
import { customerText } from '@/modules/deliveries/utils/customerErased'
import { OfferSummary } from '@/modules/deliveries/components/OfferSummary'
import { Button, DEFAULT_PAGE_SIZE, DataTable, StatusBadge } from '../../admin-web-components'
import { DeliveryAdminDto } from '../../backend-admin-sdk'
import { shortId } from '@/utils/shortId'
import { useFormat } from '@/i18n/useFormat'
import { ColumnDef, PaginationState } from '@tanstack/react-table'
import type { NextPage } from 'next'
import { useEffect, useMemo, useState } from 'react'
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
    return <span className="break-words text-sm">{name}</span>
  }
  return <span className="break-all font-mono text-xs text-muted-foreground">{courierId}</span>
}

// The columns hidden until "More columns" is pressed (row 256). The key ones (order, status,
// restaurant, rider, time and the buttons) always show, and fit a 1280 or 820 px wide window.
const MORE_COLUMNS = ['boxSize', 'deliverTo', 'price']

// How often the Offer column is refreshed, in milliseconds.
const OFFER_REFRESH_MS = 30_000

const OrdersPage: NextPage = () => {
  const { goToDeliveryDetails } = useAdminPageNavigator()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  // Which deliveries to show and the search text, both sent to the backend (row 96).
  const [listState, setListState] = useState<DeliveryListState>('all')
  const [search, setSearch] = useState<string | undefined>(undefined)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  })
  // One restaurant's whole history (spec 0017, AC-7), the only filter kept in the URL (?partnerId=), so a
  // restaurant's page can link here. The list follows the URL (a link, Back, or the Deliveries link in the
  // menu, which drops it); the select writes the URL without a reload. The list waits for the router to
  // know the query, so a link never flashes the unfiltered list first.
  // The URL is the one place the filter lives, so the list never asks without it first.
  const router = useRouter()
  const partnerId = typeof router.query.partnerId === 'string' ? router.query.partnerId : ''
  // Another restaurant (from the select, a link or Back) starts again from the first page.
  useEffect(() => {
    setPagination({ pageSize: DEFAULT_PAGE_SIZE, pageIndex: 0 })
  }, [partnerId])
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
      page: pagination.pageIndex + 1,
      perPage: pagination.pageSize,
    },
    // 0 while the tab is in the background: RTK Query does not poll at 0. `skip` until the URL is read.
    { pollingInterval: pageVisible ? OFFER_REFRESH_MS : 0, skip: !router.isReady },
  )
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
  const columns: ColumnDef<DeliveryAdminDto>[] = useMemo(
    () => [
      {
        id: 'order',
        header: t('deliveries.list.order'),
        cell: ({ row }) => {
          const d = row.original
          // Spec 0046 (AC-6): one leg of an order sent as several deliveries.
          const leg = legText(d, t)
          return (
            <div className="flex flex-col">
              <span className="text-sm font-medium">{d.orderReference || '—'}</span>
              {leg ? <span className="text-xs font-medium">{leg}</span> : null}
              {/* The last characters of the id, enough to tell deliveries apart; the full id on hover. */}
              <span className="font-mono text-xs text-muted-foreground" title={d.id}>
                {shortId(d.id)}
              </span>
            </div>
          )
        },
      },
      {
        accessorKey: 'status',
        header: t('deliveries.list.status'),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'restaurant',
        header: t('deliveries.list.restaurant'),
        cell: ({ row }) => {
          // The restaurant account (what the Restaurant filter picks), and under it the pickup
          // name the restaurant typed, when that says something else (row 256).
          const { account, pickup } = restaurantCell(row.original, restaurantById)
          return (
            <div className="flex flex-col">
              <span className="text-sm">{account ?? pickup ?? '—'}</span>
              {account && pickup ? <span className="text-xs text-muted-foreground">{pickup}</span> : null}
            </div>
          )
        },
      },
      {
        // Spec 0043 (AC-8): the box size and its units, "assumed" when the restaurant sent none.
        // One of the columns behind "More columns" (row 256).
        id: 'boxSize',
        header: t('deliveries.list.size'),
        cell: ({ row }) => <span className="text-sm">{boxSizeText(row.original, t) ?? '—'}</span>,
      },
      {
        id: 'deliverTo',
        header: t('deliveries.list.deliverTo'),
        cell: ({ row }) => <span className="text-sm">{customerText(row.original, t)}</span>,
      },
      {
        // The rider who accepted; while the delivery is offered, who holds the offer and for how
        // long (spec 0002, AC-11); a dash when neither.
        id: 'courier',
        header: t('deliveries.list.courier'),
        cell: ({ row }) => {
          const d = row.original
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
        header: t('deliveries.list.requested'),
        cell: ({ row }) => (
          <div className="flex flex-col whitespace-nowrap">
            <span className="text-sm tabular-nums">{f.time(row.original.createdAt)}</span>
            <span className="text-xs tabular-nums text-muted-foreground">{f.date(row.original.createdAt)}</span>
          </div>
        ),
      },
      {
        id: 'price',
        header: t('deliveries.list.price'),
        cell: ({ row }) => (
          <span className="text-sm tabular-nums">{f.money(row.original.totalCost, row.original.currencyCode)}</span>
        ),
      },
      {
        id: 'action',
        header: () => <span className="sr-only">{t('deliveries.list.action')}</span>,
        cell: ({ row }) => {
          const d = row.original
          return (
            // The row itself opens the delivery; the buttons stop that click from also firing.
            <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
              {/* "Assign courier" while the delivery waits for a rider; "Open" always, so the
                  delivery can be opened from the keyboard too (the row click is mouse only). */}
              <div className="flex items-center gap-2">
                {isLookingForRider(d) ? <AssignCourierCell delivery={d} /> : null}
                <Button type="button" variant="outline" size="sm" onClick={() => goToDeliveryDetails(d.id)}>
                  {t('common.open')}
                </Button>
              </div>
            </div>
          )
        },
      },
    ],
    // goToDeliveryDetails is left out: the navigator builds a new one each render, which would
    // rebuild every column for nothing; the one it closes over always works.
    // t and f change with the language, so the headers and amounts follow a switch.
    [courierNameById, restaurantById, now, t, f],
  )
  // The columns shown: every one, or the key ones only (row 256).
  const shownColumns = useMemo(
    () => (showMoreColumns ? columns : columns.filter((column) => !column.id || !MORE_COLUMNS.includes(column.id))),
    [columns, showMoreColumns],
  )

  return (
    <DefaultLayout>
      {/* "Deliveries", not "Orders": the co-op's word for the thing a courier moves. */}
      <PageHeader title={t('deliveries.list.title')} />

      {/* Stop dispatch for heat or a storm, and see when it restarts (spec 0014). */}
      <DispatchPanel />

      <DeliveriesListFilters
        state={listState}
        onStateChange={(next) => {
          setListState(next)
          // A new filter starts again from the first page.
          setPagination({ pageSize: DEFAULT_PAGE_SIZE, pageIndex: 0 })
        }}
        onSearchChange={(next) => {
          setSearch(next)
          setPagination({ pageSize: DEFAULT_PAGE_SIZE, pageIndex: 0 })
        }}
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

      <DataTable
        columns={shownColumns}
        data={getOrdersResponse.data?.data ?? []}
        serverPagination={true}
        pagination={pagination}
        onPaginationChange={setPagination}
        totalCount={getOrdersResponse.data?.pagination?.totalItems ?? 0}
        onRowClick={(order) => goToDeliveryDetails(order.id)}
      />
    </DefaultLayout>
  )
}

export default OrdersPage
