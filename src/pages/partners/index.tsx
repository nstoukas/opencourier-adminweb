import React, { useRef, useState } from 'react'
import type { NextPage } from 'next'
import { useGetPartnersQuery } from '@/api/partnersApi'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { ListBody } from '@/components/lists/ListBody'
import { ListFilters, ListSearch } from '@/components/lists/ListFilters'
import { ListPager } from '@/components/lists/ListPager'
import { DEFAULT_PAGE_SIZE, useListPage, useListPager, useListSearch } from '@/components/lists/useListPage'
import { Button, DataTable, type DataTableColumn } from '@/admin-web-components'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { formatPickupAddressForDisplay } from '@/utils/partnerPickupAddress'
import { useFormat } from '@/i18n/useFormat'
import { PartnerFormDialog } from '@/modules/partners/components/PartnerFormDialog'
import { Plus } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'

// The restaurants list (spec 0024, AC-1), with the board's search (row 106). Only what the backend
// sends today: no live or today figures (they need the backend first, see the deferred list).
const PartnersPage: NextPage = () => {
  const { goToPartnerDetails } = useAdminPageNavigator()
  // useTranslation gives t, which looks a key up in the reader's language (src/i18n/resources).
  const { t } = useTranslation()
  // The date formats in the reader's language, on Athens time (src/i18n/useFormat.ts).
  const f = useFormat()
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  // The Add Restaurant button, which gets focus back when the dialog closes.
  const addButtonRef = useRef<HTMLButtonElement>(null)
  // The search text, sent to the backend (row 106).
  // It ignores case and accents and wants every word to match (decision 106.1).
  const { text, setText, search, clear: clearSearch } = useListSearch()
  const list = useListPage(search ?? '', DEFAULT_PAGE_SIZE)

  const columns: DataTableColumn<PartnerAdminDto>[] = [
    {
      id: 'restaurant',
      head: t('partners.list.columns.restaurant'),
      cell: (partner) => {
        const address = partner.pickupAddress ? formatPickupAddressForDisplay(partner.pickupAddress) : null
        return (
          <div className="flex min-w-0 flex-col md:max-w-xs">
            <span className="font-medium">{partner.name}</span>
            {address ? (
              // One line; the full address is in the tooltip when it is cut.
              <span className="truncate text-xs font-normal text-muted-foreground" title={address}>
                {address}
              </span>
            ) : (
              // A restaurant with no pickup address cannot send a delivery, so it stands out.
              <span className="text-xs font-medium text-warning-foreground">{t('partners.list.noPickupAddress')}</span>
            )}
          </div>
        )
      },
    },
    {
      id: 'phoneNumber',
      head: t('partners.list.columns.phone'),
      isEmpty: (partner) => !partner.phoneNumber,
      cell: (partner) => partner.phoneNumber ?? '—',
    },
    {
      id: 'email',
      head: t('partners.list.columns.signInEmail'),
      isEmpty: (partner) => !partner.email,
      cell: (partner) => <span className="break-all font-mono">{partner.email ?? '—'}</span>,
    },
    {
      id: 'memberSince',
      head: t('partners.list.columns.memberSince'),
      // The SDK builds createdAt with `new Date(...)`, so it is always a Date here.
      cell: (partner) => f.monthYear(partner.createdAt),
    },
    {
      id: 'action',
      head: t('partners.list.columns.action'),
      actions: true,
      // The row itself opens the restaurant; this is the keyboard's way.
      cell: (partner) => (
        <Button type="button" variant="outline" size="sm" onClick={() => goToPartnerDetails(partner.id)}>
          {t('common.open')}
        </Button>
      ),
    },
  ]

  const getPartnersResponse = useGetPartnersQuery({ search, page: list.page, perPage: list.perPage })
  // `currentData`: only the answer to this very search, never the rows of the one before.
  const partners = getPartnersResponse.currentData
  const pager = useListPager(list, partners?.pagination?.totalItems)

  return (
    <DefaultLayout>
      <PageHeader
        title={t('partners.list.title')}
        action={
          <Button ref={addButtonRef} type="button" onClick={() => setCreateDialogOpen(true)}>
            <Plus aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('partners.list.addRestaurant')}
          </Button>
        }
      />

      <ListFilters>
        <ListSearch
          label={t('partners.search.label')}
          placeholder={t('partners.search.placeholder')}
          text={text}
          onChange={setText}
        />
      </ListFilters>

      <ListBody
        query={getPartnersResponse}
        label={t('partners.list.title')}
        isEmpty={partners?.data.length === 0}
        empty={t('partners.list.empty')}
        failed={t('partners.list.loadFailed')}
        onClearFilters={search ? clearSearch : undefined}
      >
        <DataTable
          label={t('partners.list.title')}
          columns={columns}
          data={partners?.data ?? []}
          rowKey={(partner) => partner.id}
          onRowClick={(partner) => goToPartnerDetails(partner.id)}
        />
      </ListBody>
      <ListPager pager={pager} />

      <PartnerFormDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        mode="create"
        returnFocusTo={addButtonRef}
      />
    </DefaultLayout>
  )
}

export default PartnersPage
