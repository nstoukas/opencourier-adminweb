import React, { useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { DataTable, Tabs, TabsList, TabsTrigger, type DataTableColumn } from '@/admin-web-components'
import type { ReviewRequestAdminDto, ReviewRequestStatus } from '@/backend-admin-sdk'
import { useGetInstanceConfigQuery } from '@/api/configApi'
import { useGetReviewRequestsQuery } from '@/api/reviewRequestApi'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { athensDayTime } from '@/utils/athensMonth'
import { caseText } from '@/utils/caseText'
import { useFormat } from '@/i18n/useFormat'
import { AnswerReviewButton } from './AnswerReviewDialog'
import { REVIEW_TABS, dueText, outcomeText, topicText } from './reviewDisplay'

export const REVIEWS_PAGE_SIZE = 20
export const REVIEWS_POLL_MS = 30_000

// Spec 0038 (AC-5 to AC-7): riders' review requests. Open ones come first by due date, so the overdue
// ones lead; nothing answers a request on its own, so an overdue one stays here until a person does.
// Answered and withdrawn requests stay readable under their own tabs.
export function ReviewsPage() {
  const pageVisible = usePageVisible()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [status, setStatus] = useState<ReviewRequestStatus>('OPEN')
  const f = useFormat()
  const list = useListPage(status, REVIEWS_PAGE_SIZE)
  // `currentData`, not `data`: after a tab or page change, the last tab's rows (with their Answer
  // buttons) must not sit under the new tab's header while the new list loads.
  const query = useGetReviewRequestsQuery(
    { status, page: list.page, perPage: list.perPage },
    // Riders send requests from their phones, which invalidates nothing here.
    { refetchOnFocus: true, pollingInterval: pageVisible ? REVIEWS_POLL_MS : 0 }
  )
  const { data: settings } = useGetInstanceConfigQuery({})
  const correctionMaxCents = settings?.reviewCorrectionMaxCents ?? null
  const currencyCode = settings?.currency ?? 'EUR'

  const data = query.currentData
  const pager = useListPager(list, data?.pagination?.totalItems)

  const columns: DataTableColumn<ReviewRequestAdminDto>[] = [
    {
      id: 'when',
      head:
        status === 'OPEN'
          ? t('reviews.list.due')
          : status === 'ANSWERED'
            ? t('reviews.list.answered')
            : t('reviews.list.withdrawn'),
      className: 'align-top md:whitespace-nowrap',
      cell: (request) => <ReviewWhen request={request} />,
    },
    {
      id: 'rider',
      head: t('reviews.list.rider'),
      className: 'align-top',
      cell: (request) => request.courierName,
    },
    {
      id: 'about',
      head: t('reviews.list.about'),
      className: 'align-top',
      cell: (request) => topicText(t, request.topic),
    },
    {
      id: 'delivery',
      head: t('reviews.list.delivery'),
      className: 'align-top',
      cell: (request) =>
        request.delivery ? (
          <Link
            href={{ pathname: EAdminRoutes.DELIVERY_DETAILS, query: { deliveryId: request.delivery.id } }}
            className="underline underline-offset-2"
          >
            {`${request.delivery.pickupName}, ${athensDayTime(request.delivery.createdAt)}`}
          </Link>
        ) : (
          <span className="text-muted-foreground">{t('reviews.list.general')}</span>
        ),
    },
    {
      id: 'request',
      head: status === 'ANSWERED' ? t('reviews.list.requestAndAnswer') : t('reviews.list.request'),
      className: 'align-top md:w-2/5',
      cell: (request) => (
        <>
          <p className="whitespace-pre-wrap break-words">{caseText(request.note, request.textErasedAt, t)}</p>
          <ReviewAnswer request={request} money={(cents, currency) => f.money(cents, currency ?? currencyCode)} />
        </>
      ),
    },
  ]
  if (status === 'OPEN') {
    columns.push({
      id: 'answer',
      head: t('reviews.list.answer'),
      actions: true,
      className: 'align-top',
      cell: (request) =>
        request.status === 'OPEN' ? (
          <AnswerReviewButton request={request} correctionMaxCents={correctionMaxCents} currencyCode={currencyCode} />
        ) : null,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('reviews.title')}
        description={t('reviews.description')}
      />
      <Tabs value={status} onValueChange={(value) => setStatus(value as ReviewRequestStatus)}>
        <TabsList>
          {REVIEW_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {t(tab.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div>
        <ListBody
          query={query}
          label={t('reviews.title')}
          isEmpty={data?.data.length === 0}
          empty={status === 'OPEN' ? t('reviews.list.noneOpen') : t('reviews.list.noneYet')}
          failed={t('reviews.list.loadFailed')}
        >
          <DataTable
            label={t('reviews.title')}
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

// The due time while the request waits, else when it was answered or withdrawn; and when it was sent.
function ReviewWhen({ request }: { request: ReviewRequestAdminDto }) {
  const { t } = useTranslation()
  const ended = request.status === 'ANSWERED' ? (request.answeredAt ?? request.withdrawnAt) : request.withdrawnAt
  return (
    <>
      {request.status === 'OPEN' ? (
        <>
          <span className={request.overdue ? 'font-semibold text-destructive' : undefined}>
            {dueText(t, request.dueAt, request.overdue)}
          </span>
          <div className="text-xs font-normal text-muted-foreground">
            {t('reviews.list.dueAt', { when: athensDayTime(request.dueAt) })}
          </div>
        </>
      ) : ended ? (
        athensDayTime(ended)
      ) : null}
      <div className="text-xs font-normal text-muted-foreground">
        {t('reviews.list.sentAt', { when: athensDayTime(request.createdAt) })}
      </div>
    </>
  )
}

function ReviewAnswer({
  request,
  money,
}: {
  request: ReviewRequestAdminDto
  money: (cents: number, currency: string | null | undefined) => string
}) {
  const { t } = useTranslation()
  if (request.status !== 'ANSWERED' || !request.outcome) return null
  const answer = caseText(request.answer, request.textErasedAt, t)
  return (
    <div className="mt-2 space-y-1 border-l-2 pl-3">
      <p className="font-medium">{outcomeText(t, request.outcome)}</p>
      {/* Every answer has words, so once they are erased the line always belongs here. */}
      {answer ? <p className="whitespace-pre-wrap break-words">{answer}</p> : null}
      {request.correctionCents !== null ? (
        <p>
          {t('reviews.list.payCorrection', { amount: money(request.correctionCents, request.correctionCurrency) })}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {t('reviews.list.answeredBy', { name: request.answeredBy ?? t('reviews.list.removedAdmin') })}
      </p>
    </div>
  )
}
