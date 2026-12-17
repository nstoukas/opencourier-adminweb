import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/admin-web-components'
import type { DataRequestAdminDto, DataRequestStatus } from '@/backend-admin-sdk'
import { useGetDataRequestsQuery } from '@/api/dataRequestApi'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { athensDayTime } from '@/utils/athensMonth'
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
  const [page, setPage] = useState(1)
  // `currentData`, not `data`: after a tab or page change the last tab's rows must not stay under the new header.
  const { currentData: data, isError, isFetching } = useGetDataRequestsQuery(
    { status, page, perPage: DATA_REQUESTS_PAGE_SIZE },
    { pollingInterval: pageVisible ? DATA_REQUESTS_POLL_MS : 0 }
  )
  const rows = data?.data ?? []
  const pages = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1

  // Closing the last request of a later page leaves it empty: go back to the last page that has rows.
  useEffect(() => {
    if (page > 1 && data && data.data.length === 0) setPage(Math.max(1, Math.min(page - 1, pages)))
  }, [data, page, pages])

  const changeTab = (value: string) => {
    setStatus(value as DataRequestStatus)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('privacy.requests.title')}
        description={t('privacy.requests.description')}
        action={<OpenDataRequestButton />}
      />
      <Tabs value={status} onValueChange={changeTab}>
        <TabsList>
          {DATA_REQUEST_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {t(tab.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('privacy.requests.loadFailed')}
        </p>
      ) : null}

      {isError && rows.length === 0 ? null : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {isFetching && !data ? t('common.loading') : t(`privacy.requests.empty.${status}`)}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{status === 'OPEN' ? t('privacy.requests.columns.due') : t('privacy.requests.columns.state')}</TableHead>
              <TableHead>{t('privacy.requests.columns.kind')}</TableHead>
              <TableHead>{t('privacy.requests.columns.about')}</TableHead>
              <TableHead>{t('privacy.requests.columns.received')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((request) => (
              <DataRequestRow key={request.id} request={request} />
            ))}
          </TableBody>
        </Table>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1 || isFetching}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {t('privacy.requests.previous')}
          </Button>
          <span className="text-sm text-muted-foreground">{t('privacy.requests.page', { page, pages })}</span>
          <Button
            type="button"
            variant="outline"
            disabled={page >= pages || isFetching}
            onClick={() => setPage((current) => current + 1)}
          >
            {t('privacy.requests.next')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function DataRequestRow({ request }: { request: DataRequestAdminDto }) {
  const { t } = useTranslation()
  const due = dueText(t, request.dueAt)
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap align-top">
        {request.status === 'OPEN' ? (
          <>
            <span className={due.overdue ? 'font-semibold text-destructive' : undefined}>{due.text}</span>
            <div className="text-xs text-muted-foreground">{athensDayTime(request.dueAt)}</div>
          </>
        ) : (
          <>
            {request.outcome ? outcomeText(t, request.outcome) : null}
            {request.closedAt ? <div className="text-xs text-muted-foreground">{athensDayTime(request.closedAt)}</div> : null}
          </>
        )}
      </TableCell>
      <TableCell className="align-top">
        <Link
          className="font-medium underline-offset-4 hover:underline"
          href={{ pathname: EAdminRoutes.DATA_REQUEST_DETAILS, query: { requestId: request.id } }}
        >
          {kindText(t, request.kind)}
        </Link>
      </TableCell>
      <TableCell className="align-top">{subjectText(t, request)}</TableCell>
      <TableCell className="whitespace-nowrap align-top">{athensDayTime(request.receivedAt)}</TableCell>
    </TableRow>
  )
}
