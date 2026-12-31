import React, { useState } from 'react'
import type { ReactElement } from 'react'
import type { NextPageWithLayout } from '@/pages/_app'
import { useGetProductReportsQuery } from '@/api/deliveriesApi'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { ListBody } from '@/components/lists/ListBody'
import { ListFilterButtons, ListFilters } from '@/components/lists/ListFilters'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { PageHeader } from '@/components/layouts/PageHeader'
import { ProductReportRow } from '@/modules/product-reports/ProductReportRow'
import { useTranslation } from 'react-i18next'

type State = 'open' | 'resolved' | 'all'

const PER_PAGE = 20
const STATES: { value: State; labelKey: string }[] = [
  { value: 'open', labelKey: 'productReports.page.states.open' },
  { value: 'resolved', labelKey: 'productReports.page.states.resolved' },
  { value: 'all', labelKey: 'productReports.page.states.all' },
]

// Spec 0032 (AC-6): the co-op's product reports, newest first.
const ProductReportsPage: NextPageWithLayout = () => {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [state, setState] = useState<State>('open')
  const list = useListPage(state, PER_PAGE)
  const reportsQuery = useGetProductReportsQuery({ state, page: list.page, perPage: list.perPage })
  // `currentData`: only the answer to this very filter, never the reports of the one before.
  const reports = reportsQuery.currentData
  const pager = useListPager(list, reports?.pagination?.totalItems)

  return (
    <>
      <PageHeader title={t('productReports.page.title')} description={t('productReports.page.description')} />
      <ListFilters>
        <ListFilterButtons label={t('productReports.page.show')} value={state} options={STATES} onChange={setState} />
      </ListFilters>
      <ListBody
        query={reportsQuery}
        label={t('productReports.page.title')}
        isEmpty={reports?.data.length === 0}
        empty={t('productReports.page.none')}
        failed={t('productReports.page.loadFailed')}
        onClearFilters={state !== 'open' ? () => setState('open') : undefined}
      >
        <div className="flex flex-col gap-3">
          {reports?.data.map((report) => (
            <ProductReportRow key={report.id} report={report} />
          ))}
        </div>
      </ListBody>
      <ListPager pager={pager} />
    </>
  )
}

ProductReportsPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default ProductReportsPage
