import Link from 'next/link'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Warning } from '@phosphor-icons/react'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  DataTable,
  type DataTableColumn,
} from '@/admin-web-components'
import type { RetentionJobAdminDto, RetentionRunsAdminDto } from '@/backend-admin-sdk'
import { ListBody } from '@/components/lists/ListBody'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useFormat } from '@/i18n/useFormat'
import { useRetentionRuns } from './useRetentionRuns'

// A job in plain words; one the server added after this page was written shows the server's own name for it.
const jobName = (t: TFunction, job: string): string => t(`privacy.jobs.name.${job}`, { defaultValue: job })

// With more stopped jobs than this the warning gives their number only: they stand first in the table.
const NAMED_AT_MOST = 3

// Spec 0104 (AC-2): the warning that erasing has stopped, for the top of the page.
export function StoppedJobsAlert() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const stopped = (useRetentionRuns().currentData?.jobs ?? []).filter((job) => job.warning)
  if (stopped.length === 0) return null
  return (
    <Alert variant="warning">
      <Warning aria-hidden="true" className="h-4 w-4" />
      <AlertTitle>{t('privacy.jobs.alertTitle', { count: stopped.length })}</AlertTitle>
      <AlertDescription>
        {stopped.length > NAMED_AT_MOST
          ? t('privacy.jobs.alertBodyMany')
          : t('privacy.jobs.alertBody', { jobs: stopped.map((job) => jobName(t, job.job)).join(', ') })}
      </AlertDescription>
    </Alert>
  )
}

// Spec 0078 (AC-3, AC-12): each job that erases personal data on its own, when it last worked and how much it erased
// then, the stopped ones first, and the deliveries that wait for a case to close.
export function ErasingJobsCard() {
  const { t } = useTranslation()
  // Dates and numbers in the reader's language, on Athens time.
  const f = useFormat()
  const query = useRetentionRuns({ alwaysFresh: true })
  const data = query.currentData
  const jobs = data?.jobs ?? []

  const columns: DataTableColumn<RetentionJobAdminDto>[] = [
    { id: 'what', head: t('privacy.jobs.what'), cell: (job) => jobName(t, job.job) },
    {
      id: 'lastSuccess',
      head: t('privacy.jobs.lastSuccess'),
      className: 'whitespace-nowrap tabular-nums',
      cell: (job) => (job.lastSuccessAt ? f.dateTime(job.lastSuccessAt) : t('privacy.jobs.never')),
    },
    {
      id: 'erased',
      head: t('privacy.jobs.erased'),
      numeric: true,
      cell: (job) => (job.lastSuccessAt ? f.number(job.lastErasedCount) : t('common.dash')),
    },
    { id: 'status', head: t('privacy.jobs.status'), cell: (job) => <JobStatus job={job} /> },
  ]

  return (
    <section aria-labelledby="erasing-jobs-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="erasing-jobs-title" className="text-lg font-semibold">
          {t('privacy.jobs.title')}
        </h2>
        <Button asChild variant="outline" className="max-md:min-h-12">
          <Link href={`${EAdminRoutes.INSTANCE_CONFIGURATION}#privacy`}>{t('privacy.jobs.periodsLink')}</Link>
        </Button>
      </div>
      <ListBody
        query={query}
        label={t('privacy.jobs.title')}
        // The server always lists every job, so an empty list never needs a sentence of its own.
        isEmpty={false}
        empty=""
        failed={t('privacy.jobs.loadFailed')}
      >
        <DataTable
          label={t('privacy.jobs.title')}
          columns={columns}
          data={[...jobs.filter((job) => job.warning), ...jobs.filter((job) => !job.warning)]}
          rowKey={(job) => job.job}
        />
        {data ? <WaitingDeliveries waiting={data.deliveriesWaitingOnCase} /> : null}
      </ListBody>
    </section>
  )
}

// Always a word, never colour alone (docs/DESIGN.md).
function JobStatus({ job }: { job: RetentionJobAdminDto }) {
  const { t } = useTranslation()
  if (job.warning) return <Badge variant="warning">{t('privacy.jobs.late')}</Badge>
  return (
    <Badge variant={job.lastSuccessAt ? 'secondary' : 'outline'}>
      {t(job.lastSuccessAt ? 'privacy.jobs.onTime' : 'privacy.jobs.firstRun')}
    </Badge>
  )
}

function WaitingDeliveries({ waiting }: { waiting: RetentionRunsAdminDto['deliveriesWaitingOnCase'] }) {
  const { t } = useTranslation()
  const f = useFormat()
  return (
    <div className="mt-6 space-y-1 text-sm">
      <h3 className="font-semibold">{t('privacy.waiting.title')}</h3>
      <p className="text-muted-foreground">
        {waiting.count === 0
          ? t('privacy.waiting.none')
          : // `count` picks the singular or plural sentence.
            t('privacy.waiting.count', { count: waiting.count, date: f.date(waiting.oldestEndedAt) })}
      </p>
    </div>
  )
}
