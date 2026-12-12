import { useState } from 'react'
import Link from 'next/link'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import { useMarkDeliveryIssueHandledMutation } from '@/api/deliveriesApi'
import { Button, Card, CardContent, CardHeader, CardTitle, useToast } from '@/admin-web-components'
import type { DispatchAttentionRowDto } from '@/backend-admin-sdk'
import { AssignCourierCell } from '@/modules/deliveries/components/AssignCourierCell'
import { WithdrawOfferDialog } from '@/modules/deliveries/components/WithdrawOfferDialog'
import { shortId } from '@/utils/shortId'
import { useServerText } from '@/i18n/useServerText'
import { useFormat } from '@/i18n/useFormat'
import { minutesText } from '@/utils/durationText'
import { isRedRow, minutesSince, rowHref } from './dispatchDisplay'
import { ApproveRemovalButton, DeclineRemovalButton } from './RemovalRequestActions'

function OpenButton({ row }: { row: DispatchAttentionRowDto }) {
  const { t } = useTranslation()
  return (
    <Button asChild size="sm" variant="outline">
      <Link href={rowHref(row)}>{t('common.open')}</Link>
    </Button>
  )
}

function MarkHandledButton({ row }: { row: DispatchAttentionRowDto }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [markHandled, { isLoading }] = useMarkDeliveryIssueHandledMutation()
  // Stays true until the board's refresh removes this row, so the button cannot be pressed again.
  const [saved, setSaved] = useState(false)
  const onClick = async () => {
    if (!row.deliveryId || !row.issueId) return
    try {
      await markHandled({ deliveryId: row.deliveryId, issueId: row.issueId }).unwrap()
      setSaved(true)
    } catch {
      toast({ title: t('dispatch.attention.markFailed'), variant: 'destructive' })
    }
  }
  return (
    <Button type="button" size="sm" disabled={isLoading || saved} onClick={onClick}>
      {t('dispatch.attention.markHandled')}
    </Button>
  )
}

// The buttons a row offers. One `switch` for every kind; a kind this page does not know yet (a
// newer backend, rows 24 and 111) falls through to a plain Open, so an older tab never breaks.
function RowActions({ row }: { row: DispatchAttentionRowDto }) {
  const { t } = useTranslation()
  switch (row.kind) {
    case 'WAITING_FOR_RIDER':
      return row.deliveryId && row.status ? (
        <AssignCourierCell delivery={{ id: row.deliveryId, status: row.status, courierId: row.courierId }} />
      ) : null
    // Spec 0069 (AC-3): an offer nobody answered can be withdrawn from the row; the dialog loads the order itself.
    case 'OFFER_UNANSWERED':
      return row.deliveryId && row.status ? (
        <>
          <AssignCourierCell delivery={{ id: row.deliveryId, status: row.status, courierId: row.courierId }} />
          <WithdrawOfferDialog deliveryId={row.deliveryId} expectedCourierId={row.offeredCourierId} show />
        </>
      ) : null
    case 'RIDER_REPORT':
      return (
        <>
          <OpenButton row={row} />
          <MarkHandledButton row={row} />
        </>
      )
    case 'REMOVAL_REQUEST':
      return (
        <>
          <OpenButton row={row} />
          <DeclineRemovalButton row={row} />
          <ApproveRemovalButton row={row} />
        </>
      )
    // Spec 0034 (chat), AC-17: a thread with a message dispatch has not read. Yellow, like every row
    // that is not SOS or a delivery nobody has.
    case 'UNREAD_MESSAGE':
      return (
        <Button asChild size="sm" variant="outline">
          <Link href={rowHref(row)}>{t('dispatch.attention.openChat')}</Link>
        </Button>
      )
    default:
      return <OpenButton row={row} />
  }
}

function AttentionRow({ row, nowMs }: { row: DispatchAttentionRowDto; nowMs: number }) {
  const { t } = useTranslation()
  const f = useFormat()
  const { sentenceText } = useServerText()
  // The row's sentence in the reader's language from its code, else the server's English (spec 0054,
  // review of 2026-11-22). After the first line `detail` holds only a note, the person's own words, which
  // stays the second line as written.
  const [englishHeadline, ...rest] = row.detail.split('\n')
  const headline = sentenceText('board', row.detailCode, row.detailParams, englishHeadline ?? '')
  const reference = row.orderReference ? `#${row.orderReference} · ` : ''
  // The offer row is the one kind that can arrive with no time (spec 0034, AC-5).
  const minutes = row.since === null ? null : minutesSince(row.since, nowMs)
  const whoAndWhere = [row.customerLabel, row.restaurantName ? t('dispatch.attention.fromRestaurant', { name: row.restaurantName }) : null]
    .filter(Boolean)
    .join(' · ')
  // A report's note is its second line; a delivery still looking for a rider says who it is for.
  const second =
    rest.join('\n') || (row.kind === 'WAITING_FOR_RIDER' || row.kind === 'OFFER_UNANSWERED' ? whoAndWhere : '')

  // Spec 0069 (AC-2): a stuck offer is red, like a delivery nobody has.
  const red = isRedRow(row.kind) || row.stuck === true
  return (
    <li
      data-testid="attention-row"
      data-kind={row.kind}
      data-stuck={row.stuck === true ? 'true' : undefined}
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
    >
      {/* Row 264: the words keep at least 16rem; when the buttons would leave less, they move to their own line
          below instead of squeezing the sentence into a narrow column (the board's half width card at 1280 px). */}
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
        <span
          aria-hidden="true"
          className={`mt-1.5 size-2.5 shrink-0 rounded-full ${red ? 'bg-destructive' : 'bg-warning'}`}
        />
        {/* The dot's meaning for anyone who cannot see its colour. */}
        <span className="sr-only">{red ? t('dispatch.attention.red') : t('dispatch.attention.yellow')}</span>
        <div className="min-w-0 space-y-0.5 text-sm">
          <p className="break-words font-medium">
            <Link href={rowHref(row)} className="hover:underline">
              {reference}
              {headline}
            </Link>
            {minutes !== null ? (
              <span className="font-normal text-muted-foreground">
                {/* Spec 0069 (AC-2): a stuck offer older than a day says since when, not thousands of minutes. */}
                {row.stuck === true && minutes >= 24 * 60 && row.since
                  ? t('dispatch.attention.stuckSince', { date: f.dateTime(row.since) })
                  : t('dispatch.attention.minutes', { duration: minutesText(minutes, t) })}
              </span>
            ) : null}
          </p>
          {second ? <p className="whitespace-pre-wrap break-words text-muted-foreground">{second}</p> : null}
          {/* Spec 0048 (AC-12): one of two orders offered together to one rider, answered together. */}
          {row.pairedDeliveryId ? (
            <p className="text-muted-foreground" data-testid="attention-pair">
              {/* Row 81: an add on names the job it would ride with. */}
              {row.addOn ? t('dispatch.attention.addOn') : t('dispatch.attention.pair')}{' '}
              {/* agy review of row 80: the short id beside the reference (this repo's AGENTS.md), and the short id
                  alone when the other order has no reference. */}
              <Link href={`/deliveries/${row.pairedDeliveryId}`} className="underline" title={row.pairedDeliveryId}>
                {row.pairedOrderReference
                  ? `#${row.pairedOrderReference} · ${shortId(row.pairedDeliveryId)}`
                  : t('dispatch.attention.pairDelivery', { id: shortId(row.pairedDeliveryId) })}
              </Link>
            </p>
          ) : null}
        </div>
      </div>
      <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
        <RowActions row={row} />
      </div>
    </li>
  )
}

type Props = {
  rows: DispatchAttentionRowDto[]
  more: number
  nowMs: number
}

// Everything that needs a person, SOS first and then the oldest, in the order the backend sends.
export function AttentionList({ rows, more, nowMs }: Props) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{t('dispatch.attention.title', { number: rows.length + more })}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t('dispatch.attention.nothing')}</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <AttentionRow key={row.id} row={row} nowMs={nowMs} />
            ))}
          </ul>
        )}
        {more > 0 ? <p className="mt-3 text-sm text-muted-foreground">{t('dispatch.attention.more', { number: more })}</p> : null}
      </CardContent>
    </Card>
  )
}
