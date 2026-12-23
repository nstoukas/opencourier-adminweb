import { useGetCouriersQuery } from '@/api/couriersApi'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { DEFAULT_PAGE_SIZE, useListPage, useListPager, useListSearch } from '@/components/lists/useListPage'
import { Button, DataTable, StatusBadge, type DataTableColumn } from '../../admin-web-components'
import type { CourierAdminDto } from '../../backend-admin-sdk'
import { courierName, deliverySettingLabel } from '@/modules/couriers/courierDisplay'
import { useFormat } from '@/i18n/useFormat'
import { CouriersListFilters, type CourierListStatus } from '@/modules/couriers/CouriersListFilters'
import { AddCourierDialog } from '@/modules/couriers/AddCourierDialog'
import { UserPlus } from '@phosphor-icons/react'
import type { NextPage } from 'next'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const CouriersPage: NextPage = () => {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat formats the month.
  const { t } = useTranslation()
  const f = useFormat()
  const { goToCourierDetails } = useAdminPageNavigator()
  // The Add courier dialog (spec 0013), and its button, which gets focus back on close.
  const [addOpen, setAddOpen] = useState(false)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  // Which riders to show and the search text, both sent to the backend (row 97).
  const [status, setStatus] = useState<CourierListStatus>('all')
  const { text, setText, search, clear: clearSearch } = useListSearch()
  const list = useListPage(JSON.stringify([status, search]), DEFAULT_PAGE_SIZE)

  // The board's columns (spec 0012, AC-1). Nothing here rates, counts or tracks a rider (value 5):
  // no acceptance rate, no online time, no totals, no location, no vehicle (all mopeds).
  const columns: DataTableColumn<CourierAdminDto>[] = [
    {
      id: 'courier',
      head: t('couriers.list.courier'),
      cell: (courier) => (
        <div className="flex flex-col">
          <span className="font-medium">{courierName(courier, t)}</span>
          <span className="text-xs font-normal text-muted-foreground">{courier.phoneNumber ?? '—'}</span>
        </div>
      ),
    },
    {
      id: 'status',
      head: t('couriers.list.status'),
      // Spec 0051 (AC-6, cross check 14): a deactivated rider is labelled, never hidden.
      cell: (courier) =>
        courier.deactivatedAt ? (
          <span className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-xs font-medium">
            {t('couriers.list.deactivated')}
          </span>
        ) : (
          <StatusBadge kind="courier" status={courier.status} />
        ),
    },
    {
      id: 'offers',
      head: t('couriers.field.deliverySetting'),
      cell: (courier) => deliverySettingLabel(courier.deliverySetting, t),
    },
    {
      id: 'memberSince',
      head: t('couriers.list.memberSince'),
      cell: (courier) => f.monthYear(courier.createdAt),
    },
    {
      id: 'action',
      head: t('couriers.list.action'),
      actions: true,
      // The row itself opens the courier; this is the keyboard's way.
      cell: (courier) => (
        <Button type="button" variant="outline" size="sm" onClick={() => goToCourierDetails(courier.id)}>
          {t('common.open')}
        </Button>
      ),
    },
  ]

  // Riders go Online and Offline on their own, so the list asks again every 30 s while the tab is
  // visible, as the deliveries list does (row 97 review); 0 while hidden: RTK Query does not poll at 0.
  const pageVisible = usePageVisible()
  const getCouriersResponse = useGetCouriersQuery(
    {
      status,
      search,
      page: list.page,
      perPage: list.perPage,
    },
    { pollingInterval: pageVisible ? 30_000 : 0 },
  )
  // `currentData`: only the answer to these very filters, never the rows of the ones before.
  const couriers = getCouriersResponse.currentData
  const pager = useListPager(list, couriers?.pagination?.totalItems)

  const filtered = status !== 'all' || !!search
  const clearFilters = () => {
    setStatus('all')
    clearSearch()
  }

  return (
    <DefaultLayout>
      <PageHeader
        title={t('couriers.list.title')}
        action={
          <Button ref={addButtonRef} type="button" onClick={() => setAddOpen(true)}>
            <UserPlus aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('couriers.add.title')}
          </Button>
        }
      />
      {/* The co-op issues every rider's login here: there is no public sign up (spec 0013). */}
      <AddCourierDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        returnFocusTo={addButtonRef}
        onOpenCourier={(id) => goToCourierDetails(id)}
      />

      <CouriersListFilters status={status} onStatusChange={setStatus} text={text} onTextChange={setText} />

      <ListBody
        query={getCouriersResponse}
        label={t('couriers.list.title')}
        isEmpty={couriers?.data.length === 0}
        empty={t('couriers.list.empty')}
        failed={t('couriers.list.loadFailed')}
        onClearFilters={filtered ? clearFilters : undefined}
      >
        <DataTable
          label={t('couriers.list.title')}
          columns={columns}
          data={couriers?.data ?? []}
          rowKey={(courier) => courier.id}
          onRowClick={(courier) => goToCourierDetails(courier.id)}
        />
      </ListBody>
      <ListPager pager={pager} />
    </DefaultLayout>
  )
}

export default CouriersPage
