import { useGetClosedSosQuery, useGetCurrentSosQuery } from '@/api/sosApi'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { useFormat } from '@/i18n/useFormat'
import { riderName } from '@/modules/sos/sosAlerts'
import { closedByName, outcomeLabel, riderEnd, sosTime } from '@/modules/sos/sosDisplay'
import { SosStateBadge } from '@/modules/sos/SosStateBadge'
import { NextPageWithLayout } from '@/pages/_app'
import { caseText } from '@/utils/caseText'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { DEFAULT_PAGE_SIZE, useListPage, useListPager } from '@/components/lists/useListPage'
import { Button, DataTable, type DataTableColumn } from '../../admin-web-components'
import type { SosIncidentAdminDto } from '../../backend-admin-sdk'
import { useRouter } from 'next/router'
import { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

const openPath = (id: string) => `/sos/${encodeURIComponent(id)}`

// The columns both lists share (AC-9): the rider, when it started, how the rider ended it, the
// close, the outcome and the note. Never a count of a rider's incidents (decision 73.7).
function useColumns(): DataTableColumn<SosIncidentAdminDto>[] {
  const router = useRouter()
  // useTranslation gives t, which looks a key up in the reader's language; useFormat gives times in it.
  const { t } = useTranslation()
  const f = useFormat()
  return [
    {
      id: 'rider',
      head: t('sos.details.rider'),
      cell: (incident) => <span className="font-medium">{riderName(incident)}</span>,
    },
    {
      id: 'state',
      head: t('sos.list.state'),
      cell: (incident) => <SosStateBadge state={incident.state} />,
    },
    {
      id: 'started',
      head: t('sos.details.started'),
      cell: (incident) => sosTime(f, incident.startedAt),
    },
    {
      id: 'riderEnd',
      head: t('sos.list.riderEnd'),
      isEmpty: (incident) => !riderEnd(incident, t, f),
      cell: (incident) => riderEnd(incident, t, f) ?? t('common.dash'),
    },
    {
      id: 'closed',
      head: t('sos.details.closed'),
      isEmpty: (incident) => !incident.closedAt,
      cell: (incident) =>
        incident.closedAt ? (
          <div className="flex flex-col">
            <span>{sosTime(f, incident.closedAt)}</span>
            <span className="text-xs text-muted-foreground">{closedByName(incident, t)}</span>
          </div>
        ) : (
          t('common.dash')
        ),
    },
    {
      id: 'outcome',
      head: t('sos.details.outcome'),
      isEmpty: (incident) => !incident.outcome,
      cell: (incident) => (incident.outcome ? outcomeLabel(incident.outcome, t) : t('common.dash')),
    },
    {
      id: 'note',
      head: t('sos.details.note'),
      isEmpty: (incident) => !caseText(incident.note, incident.textErasedAt, t),
      cell: (incident) => (
        <span className="line-clamp-2 md:max-w-xs">
          {caseText(incident.note, incident.textErasedAt, t) ?? t('common.dash')}
        </span>
      ),
    },
    {
      id: 'action',
      head: t('sos.list.action'),
      actions: true,
      cell: (incident) => (
        <Button type="button" variant="outline" size="sm" onClick={() => void router.push(openPath(incident.id))}>
          {t('common.open')}
        </Button>
      ),
    },
  ]
}

// Spec 0022 (AC-9): riders' SOS incidents. Active and awaiting close on top, all of them; then the
// closed ones, newest first, a page at a time.
const SosPage: NextPageWithLayout = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const columns = useColumns()
  // The same query the banner polls every 10 s, so this list stays as fresh as the banner.
  const current = useGetCurrentSosQuery()
  const list = useListPage('closed', DEFAULT_PAGE_SIZE)
  const closed = useGetClosedSosQuery({ page: list.page, limit: list.perPage })
  const pager = useListPager(list, closed.currentData?.pagination.totalItems)

  return (
    <>
      <PageHeader
        title="SOS"
        description={t('sos.list.description')}
      />
      <section aria-labelledby="sos-current" className="mb-8 flex flex-col gap-3">
        <h2 id="sos-current" className="text-lg font-semibold">
          {t('sos.list.openNow')}
        </h2>
        {/* A failed ask is said in words, in red, never shown as "No rider has an open SOS." (row 73 review). */}
        <ListBody
          query={current}
          label={t('sos.list.openNow')}
          isEmpty={current.currentData?.length === 0}
          empty={t('sos.list.none')}
          failed={t('sos.list.unreachable')}
          urgent
        >
          <DataTable
            label={t('sos.list.openNow')}
            columns={columns}
            data={current.currentData ?? []}
            rowKey={(incident) => incident.id}
            onRowClick={(incident) => void router.push(openPath(incident.id))}
          />
        </ListBody>
      </section>
      <section aria-labelledby="sos-closed" className="flex flex-col gap-3">
        <h2 id="sos-closed" className="text-lg font-semibold">
          {t('sos.list.closed')}
        </h2>
        <ListBody
          query={closed}
          label={t('sos.list.closed')}
          isEmpty={closed.currentData?.data.length === 0}
          empty={t('sos.list.noneClosed')}
          failed={t('sos.list.closedFailed')}
        >
          <DataTable
            label={t('sos.list.closed')}
            columns={columns}
            data={closed.currentData?.data ?? []}
            rowKey={(incident) => incident.id}
            onRowClick={(incident) => void router.push(openPath(incident.id))}
          />
        </ListBody>
        <ListPager pager={pager} hideTotal />
      </section>
    </>
  )
}

// getLayout wraps the page in the sidebar layout once, so it stays mounted between pages.
SosPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default SosPage
