import React from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { DataTable, Tabs, TabsList, TabsTrigger, type DataTableColumn } from '@/admin-web-components'
import { useGetTimeWorkedTotalsQuery } from '@/api/timeWorkedApi'
import type { TimeWorkedTotalsBy, TimeWorkedTotalsDto } from '@/backend-admin-sdk'
import { ListBody } from '@/components/lists/ListBody'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import type { ServerError } from '@/i18n/serverText'
import { showMessage } from '@/i18n/shownMessage'
import type { Language } from '@/i18n/language'
import { DayRangeForm } from './DayRangeForm'
import {
  DayRange,
  TOTALS_MAX_DAYS,
  formatDay,
  formatDuration,
  formatShare,
  rangeFromQuery,
  weekPart,
} from './timeWorkedFormat'

type Row = TimeWorkedTotalsDto['rows'][number]

// The default range: the last four weeks.
const DEFAULT_DAYS = 28

function periodLabel(period: string, by: TimeWorkedTotalsBy, t: TFunction, language: Language): string {
  const text = formatDay(period, by === 'day', language)
  return by === 'week' ? t('timeWorked.page.weekOf', { date: text }) : text
}

// Spec 0040, AC-14 and AC-16. The co-op's time worked, by day or by Monday week, over a chosen range:
// how many riders worked and how their hours split between jobs, paid waiting and unpaid time. Admins
// see every row whatever the rider count. No row names, counts or orders a rider.
export function TimeWorkedPage() {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat gives money in it.
  const { t } = useTranslation()
  const f = useFormat()
  const router = useRouter()
  // errorText: the server's refusal in the reader's language, or our own sentence when it gave none.
  const { errorText } = useServerText()
  const { range, problem } = rangeFromQuery(
    router.query.from,
    router.query.to,
    TOTALS_MAX_DAYS,
    DEFAULT_DAYS,
    new Date()
  )
  const by: TimeWorkedTotalsBy = router.query.by === 'week' ? 'week' : 'day'
  const query = useGetTimeWorkedTotalsQuery({ ...range, by }, { skip: !router.isReady })
  // currentData: a new range never shows the previous range's rows (adminweb AGENTS.md).
  const data = query.currentData
  // Spec 0078 (AC-9): the first day still kept is the server's to say. `data` (not currentData) also holds the last good
  // answer, so the form still knows that day after a refusal. A link to older days gets the server's own refusal.
  const keptFrom = query.data?.keptFrom
  const money = (cents: number | null) => (cents === null ? t('common.dash') : f.money(cents, data?.currencyCode))

  const go = (next: DayRange, nextBy: TimeWorkedTotalsBy) =>
    router.push({
      pathname: EAdminRoutes.TIME_WORKED,
      query: { from: next.from, to: next.to, by: nextBy },
    })

  // Spec 0078: the server refuses days it no longer keeps. Asking again would bring the same answer.
  const refused = (query.error as ServerError | undefined)?.statusCode === 400

  // One column of hours or money. No total under them: "per hour" leaves out money outside a shift, so a sum would lie.
  const figure = (id: string, head: string, cell: (row: Row) => string | number): DataTableColumn<Row> => ({
    id,
    head,
    numeric: true,
    isEmpty: (row) => cell(row) === t('common.dash'),
    cell,
  })
  const columns: DataTableColumn<Row>[] = [
    {
      id: 'period',
      head: by === 'week' ? t('timeWorked.page.week') : t('timeWorked.page.day'),
      className: 'font-medium',
      cell: (row) => {
        // A week cut by the range says so, or its few days would read like a bad week.
        const part = by === 'week' ? weekPart(row.period, range, t, f.language) : null
        return (
          <>
            {periodLabel(row.period, by, t, f.language)}
            {part ? <span className="block text-xs font-normal text-muted-foreground">{part}</span> : null}
          </>
        )
      },
    },
    figure('riders', t('timeWorked.page.riders'), (row) => row.riderCount),
    figure('timeWorked', t('timeWorked.page.timeWorked'), (row) => formatDuration(row.workSeconds, t)),
    figure('jobs', t('timeWorked.page.jobs'), (row) => formatDuration(row.jobSeconds, t)),
    figure('paidWaiting', t('timeWorked.page.paidWaiting'), (row) => formatDuration(row.paidWaitSeconds, t)),
    figure('unpaid', t('timeWorked.page.unpaid'), (row) => formatDuration(row.unpaidSeconds, t)),
    figure('unpaidShare', t('timeWorked.page.unpaidShare'), (row) => formatShare(row.unpaidSeconds, row.workSeconds)),
    figure('money', t('timeWorked.page.money'), (row) => money(row.moneyCents)),
    figure('notInShift', t('timeWorked.page.notInShift'), (row) => money(row.unlinkedMoneyCents)),
    figure('perHour', t('timeWorked.page.perHour'), (row) => money(row.centsPerHour)),
  ]

  return (
    <>
      <PageHeader
        title={t('timeWorked.page.title')}
        description={t('timeWorked.page.description')}
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <DayRangeForm
          idPrefix="time-worked"
          value={range}
          maxDays={TOTALS_MAX_DAYS}
          keptFrom={keptFrom}
          onChange={(next) => go(next, by)}
        />
        <Tabs value={by} onValueChange={(value) => go(range, value === 'week' ? 'week' : 'day')}>
          <TabsList aria-label={t('timeWorked.page.groupBy')}>
            <TabsTrigger value="day">{t('timeWorked.page.byDay')}</TabsTrigger>
            <TabsTrigger value="week">{t('timeWorked.page.byWeek')}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {problem ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {`${showMessage(problem, t)} ${t('timeWorked.page.showingLast', { days: DEFAULT_DAYS })}`}
        </p>
      ) : null}

      <ListBody
        query={query}
        label={t('timeWorked.page.title')}
        isEmpty={data?.rows.length === 0}
        empty={t('timeWorked.page.noDays')}
        failed={errorText(query.error, t('timeWorked.page.loadFailed'))}
        canRetry={!refused}
      >
        <DataTable
          label={t('timeWorked.page.title')}
          columns={columns}
          data={data?.rows ?? []}
          rowKey={(row) => row.period}
        />
        <p className="mt-4 text-sm text-muted-foreground">{t('timeWorked.page.footnote')}</p>
      </ListBody>
    </>
  )
}
