import { useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { DataTable, Tabs, TabsList, TabsTrigger, type DataTableColumn } from '@/admin-web-components'
import type { DataRequestAdminDto, DataRequestStatus } from '@/backend-admin-sdk'
import { useGetDataRequestsQuery } from '@/api/dataRequestApi'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { athensDay, athensDayTime } from '@/utils/athensMonth'
import { DATA_REQUEST_TABS, dueText, kindText, outcomeText, subjectText } from './dataRequestDisplay'
import { OpenDataRequestButton } from './OpenDataRequestDialog'

const DATA_REQUESTS_PAGE_SIZE = 20
const DATA_REQUESTS_POLL_MS = 60_000

// Spec 0078 (AC-13): people's requests about their data. Open ones by due day, so the most urgent lead; closed ones
// newest first. Another admin may act meanwhile, so the list is asked again every minute while the tab shows.
export function DataRequestsPage() {
  const pageVisible = usePageVisible()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [status, setStatus] = useState<DataRequestStatus>('OPEN')
  const list = useListPage(status, DATA_REQUESTS_PAGE_SIZE)
  // `currentData`, not `data`: after a tab or page change the last tab's rows must not stay under the new header.
  const query = useGetDataRequestsQuery(
    { status, page: list.page, perPage: list.perPage },
    { refetchOnFocus: true, pollingInterval: pageVisible ? DATA_REQUESTS_POLL_MS : 0 }
  )
  const data = query.currentData
  const pager = useListPager(list, data?.total)

  const columns: DataTableColumn<DataRequestAdminDto>[] = [
    {
      id: 'due',
      head: status === 'OPEN' ? t('privacy.requests.columns.due') : t('privacy.requests.columns.state'),
      className: 'align-top md:whitespace-nowrap',
      cell: (request) => {
        const due = dueText(t, request.dueAt)
        return request.status === 'OPEN' ? (
          <>
            <span className={due.overdue ? 'font-semibold text-destructive' : undefined}>{due.text}</span>
            <div className="text-xs font-normal text-muted-foreground">{athensDayTime(request.dueAt)}</div>
          </>
        ) : (
          <>
            {request.outcome ? outcomeText(t, request.outcome) : null}
            {request.closedAt ? (
              <div className="text-xs font-normal text-muted-foreground">{athensDayTime(request.closedAt)}</div>
            ) : null}
          </>
        )
      },
    },
    {
      id: 'kind',
      head: t('privacy.requests.columns.kind'),
      className: 'align-top',
      cell: (request) => (
        // Underlined always: the only way into the request, and a phone has no hover to show it.
        <Link
          className="font-medium underline underline-offset-2"
          href={{ pathname: EAdminRoutes.DATA_REQUEST_DETAILS, query: { requestId: request.id } }}
        >
          {kindText(t, request.kind)}
        </Link>
      ),
    },
    {
      id: 'about',
      head: t('privacy.requests.columns.about'),
      className: 'align-top',
      cell: (request) => subjectText(t, request),
    },
    {
      id: 'received',
      head: t('privacy.requests.columns.received'),
      className: 'align-top md:whitespace-nowrap',
      cell: (request) => athensDay(request.receivedAt),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('privacy.requests.title')}
        description={t('privacy.requests.description')}
        action={<OpenDataRequestButton />}
      />
      <Tabs value={status} onValueChange={(value) => setStatus(value as DataRequestStatus)}>
        <TabsList>
          {DATA_REQUEST_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {t(tab.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div>
        <ListBody
          query={query}
          label={t('privacy.requests.title')}
          isEmpty={data?.data.length === 0}
          empty={t(`privacy.requests.empty.${status}`)}
          failed={t('privacy.requests.loadFailed')}
        >
          <DataTable
            label={t('privacy.requests.title')}
            columns={columns}
            data={data?.data ?? []}
            rowKey={(request) => request.id}
          />
        </ListBody>
        <ListPager pager={pager} />
      </div>
    </div>
  )
}
