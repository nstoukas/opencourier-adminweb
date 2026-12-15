import Link from 'next/link'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Warning } from '@phosphor-icons/react'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin-web-components'
import type { RetentionJobAdminDto, RetentionRunsAdminDto } from '@/backend-admin-sdk'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useFormat } from '@/i18n/useFormat'
import { useRetentionRuns } from './useRetentionRuns'

// A job in plain words; one the server added after this page was written shows the server's own name for it.
const jobName = (t: TFunction, job: string): string => t(`privacy.jobs.name.${job}`, { defaultValue: job })

// Spec 0078 (AC-3, AC-12): each job that erases personal data on its own, when it last worked and how much it erased
// then, a warning in words when one has stopped, and the deliveries that wait for a case to close.
export function ErasingJobsCard() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { data, isError } = useRetentionRuns({ alwaysFresh: true })

  return (
    <section aria-labelledby="erasing-jobs-title">
      <Card>
        <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2 space-y-0">
          <h2 id="erasing-jobs-title" className="text-2xl font-semibold">
            {t('privacy.jobs.title')}
          </h2>
          <Link href={`${EAdminRoutes.INSTANCE_CONFIGURATION}#privacy`} className="text-sm underline underline-offset-2">
            {t('privacy.jobs.periodsLink')}
          </Link>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* A refresh that fails keeps the last answer on the page, so it says that it may be old. */}
          {isError ? (
            <p role="alert" className="text-sm text-destructive">
              {t(data ? 'privacy.jobs.notRefreshed' : 'privacy.jobs.loadFailed')}
            </p>
          ) : null}
          {data ? (
            <>
              <StoppedJobsAlert jobs={data.jobs} />
              <JobsTable jobs={data.jobs} />
              <WaitingDeliveries waiting={data.deliveriesWaitingOnCase} />
            </>
          ) : isError ? null : (
            <div role="status" aria-label={t('common.loading')}>
              <Skeleton className="h-40 w-full" />
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function StoppedJobsAlert({ jobs }: { jobs: RetentionJobAdminDto[] }) {
  const { t } = useTranslation()
  const stopped = jobs.filter((job) => job.warning)
  if (stopped.length === 0) return null
  return (
    <Alert variant="warning">
      <Warning aria-hidden="true" className="h-4 w-4" />
      <AlertTitle>{t('privacy.jobs.alertTitle', { count: stopped.length })}</AlertTitle>
      <AlertDescription>
        {t('privacy.jobs.alertBody', { jobs: stopped.map((job) => jobName(t, job.job)).join(', ') })}
      </AlertDescription>
    </Alert>
  )
}

function JobsTable({ jobs }: { jobs: RetentionJobAdminDto[] }) {
  const { t } = useTranslation()
  // Dates and numbers in the reader's language, on Athens time.
  const f = useFormat()
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('privacy.jobs.what')}</TableHead>
          <TableHead>{t('privacy.jobs.lastSuccess')}</TableHead>
          <TableHead>{t('privacy.jobs.erased')}</TableHead>
          <TableHead>{t('privacy.jobs.status')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jobs.map((job) => (
          <TableRow key={job.job}>
            <TableCell className="font-medium">{jobName(t, job.job)}</TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">
              {job.lastSuccessAt ? f.dateTime(job.lastSuccessAt) : t('privacy.jobs.never')}
            </TableCell>
            <TableCell className="tabular-nums">{f.number(job.lastErasedCount)}</TableCell>
            <TableCell>
              <JobStatus job={job} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

// Always a word, never colour alone (docs/DESIGN.md).
function JobStatus({ job }: { job: RetentionJobAdminDto }) {
  const { t } = useTranslation()
  if (job.warning) return <Badge variant="warning">{t('privacy.jobs.late')}</Badge>
  return <>{t(job.lastSuccessAt ? 'privacy.jobs.onTime' : 'privacy.jobs.firstRun')}</>
}

function WaitingDeliveries({ waiting }: { waiting: RetentionRunsAdminDto['deliveriesWaitingOnCase'] }) {
  const { t } = useTranslation()
  const f = useFormat()
  return (
    <div className="space-y-1 text-sm">
      <h3 className="font-medium">{t('privacy.waiting.title')}</h3>
      <p className="text-muted-foreground">
        {waiting.count === 0
          ? t('privacy.waiting.none')
          : // `count` picks the singular or plural sentence.
            t('privacy.waiting.count', { count: waiting.count, date: f.date(waiting.oldestEndedAt) })}
      </p>
    </div>
  )
}
