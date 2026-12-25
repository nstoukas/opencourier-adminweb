import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import {
  ChatCircle,
  CheckCircle,
  Coins,
  HandPalm,
  HourglassMedium,
  Info,
  Siren,
  Storefront,
  Warning,
  WarningCircle,
  type Icon,
} from '@phosphor-icons/react'
import { useMarkDeliveryIssueHandledMutation } from '@/api/deliveriesApi'
import { Button, useToast } from '@/admin-web-components'
import type { DispatchAttentionRowDto } from '@/backend-admin-sdk'
import { AssignCourierCell } from '@/modules/deliveries/components/AssignCourierCell'
import { WithdrawOfferDialog } from '@/modules/deliveries/components/WithdrawOfferDialog'
import { orderName, shownReference } from '@/utils/orderReference'
import { shortId } from '@/utils/shortId'
import { useServerText } from '@/i18n/useServerText'
import { useFormat } from '@/i18n/useFormat'
import { cn } from '@/ui-shared-utils'
import { minutesText } from '@/utils/durationText'
import { isRedRow, minutesSince, rowHref } from './dispatchDisplay'
import { ApproveRemovalButton, DeclineRemovalButton } from './RemovalRequestActions'

function OpenButton({ row }: { row: DispatchAttentionRowDto }) {
  const { t } = useTranslation()
  return (
    // `text-foreground`: on the red SOS row the words around it are white.
    <Button asChild size="sm" variant="outline" className="text-foreground">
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
    <Button
      type="button"
      size="sm"
      className="h-auto min-h-8 whitespace-normal"
      disabled={isLoading || saved}
      onClick={onClick}
    >
      {t('dispatch.attention.markHandled')}
    </Button>
  )
}

// The buttons a row offers. One `switch` for every kind; a kind this page does not know yet (a
// newer backend, rows 24 and 111) falls through to a plain Open, so an older tab never breaks.
function RowActions({
  row,
  onDialog,
}: {
  row: DispatchAttentionRowDto
  // Told when a dialog of this row opens or closes, so the list keeps the row until then.
  onDialog: (open: boolean) => void
}) {
  const { t } = useTranslation()
  switch (row.kind) {
    case 'WAITING_FOR_RIDER':
      return row.deliveryId && row.status ? (
        <AssignCourierCell
          delivery={{ id: row.deliveryId, status: row.status, courierId: row.courierId }}
          onOpenChange={onDialog}
        />
      ) : null
    // Spec 0069 (AC-3): an offer nobody answered can be withdrawn from the row; the dialog loads the order itself.
    case 'OFFER_UNANSWERED':
      return row.deliveryId && row.status ? (
        <>
          <AssignCourierCell
            delivery={{ id: row.deliveryId, status: row.status, courierId: row.courierId }}
            onOpenChange={onDialog}
          />
          <WithdrawOfferDialog
            deliveryId={row.deliveryId}
            expectedCourierId={row.offeredCourierId}
            show
            onOpenChange={onDialog}
          />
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
          <DeclineRemovalButton row={row} onOpenChange={onDialog} />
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

// What a row is about, at a glance. A kind this page does not know yet gets `Info`.
const KIND_ICON: Record<string, Icon> = {
  SOS: Siren,
  WAITING_FOR_RIDER: WarningCircle,
  OFFER_UNANSWERED: HourglassMedium,
  RESTAURANT_LATE: Storefront,
  RIDER_REPORT: Warning,
  REMOVAL_REQUEST: HandPalm,
  UNREAD_MESSAGE: ChatCircle,
  // Spec 0109 (AC-9): pay or payment records still unfinished a day after they were earned.
  MONEY_UNFINISHED: Coins,
}

// The sentence about two orders names the other one by its stored reference, which can hold a machine made id (row 397),
// so that one value is replaced by the order's shown name. The backend calls it `otherOrder`, or `job` for an add on.
function shownDetailParams(row: DispatchAttentionRowDto): DispatchAttentionRowDto['detailParams'] {
  if (!row.detailParams || !row.pairedDeliveryId) return row.detailParams
  // `{ ...params }` is a copy, so the answer kept in the store is not changed.
  const params = { ...row.detailParams }
  const otherOrder = orderName(row.pairedOrderReference, row.pairedDeliveryId)
  if (params.otherOrder) params.otherOrder = otherOrder
  if (params.job) params.job = otherOrder
  return params
}

function AttentionRow({
  row,
  nowMs,
  onDialog,
}: {
  row: DispatchAttentionRowDto
  nowMs: number
  onDialog: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useFormat()
  const { sentenceText } = useServerText()
  // The row's sentence in the reader's language from its code, else the server's English (spec 0054,
  // review of 2026-11-22). After the first line `detail` holds only a note, the person's own words, which
  // stays the second line as written.
  const [englishHeadline, ...rest] = row.detail.split('\n')
  const headline = sentenceText('board', row.detailCode, shownDetailParams(row), englishHeadline ?? '')
  const reference = row.orderReference ? `#${orderName(row.orderReference, row.deliveryId)} · ` : ''
  const pairedReference = shownReference(row.pairedOrderReference)
  // The offer row is the one kind that can arrive with no time (spec 0034, AC-5).
  const minutes = row.since === null ? null : minutesSince(row.since, nowMs)
  const whoAndWhere = [
    row.customerLabel,
    row.restaurantName ? t('dispatch.attention.fromRestaurant', { name: row.restaurantName }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  // A report's note is its second line; a delivery still looking for a rider says who it is for.
  const second =
    rest.join('\n') || (row.kind === 'WAITING_FOR_RIDER' || row.kind === 'OFFER_UNANSWERED' ? whoAndWhere : '')

  // Spec 0069 (AC-2): a stuck offer is red, like a delivery nobody has.
  const red = isRedRow(row.kind) || row.stuck === true
  // An SOS stands out from every other red row: the whole row is red, its words white.
  const sos = row.kind === 'SOS'
  const muted = sos ? 'text-destructive-foreground' : 'text-muted-foreground'
  const KindIcon = KIND_ICON[row.kind] ?? Info
  return (
    <li
      data-testid="attention-row"
      data-kind={row.kind}
      data-stuck={row.stuck === true ? 'true' : undefined}
      className={cn('flex items-start gap-3 py-4', sos && 'rounded-lg bg-destructive px-4 text-destructive-foreground')}
    >
      <span
        aria-hidden="true"
        data-testid="attention-icon"
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full',
          sos ? '' : red ? 'bg-destructive-soft text-destructive' : 'bg-warning-soft text-warning-foreground',
        )}
      >
        <KindIcon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="min-w-0 pt-1.5 text-sm">
          {/* The colour's meaning for anyone who cannot see it. */}
          <span className="sr-only">{red ? t('dispatch.attention.red') : t('dispatch.attention.yellow')}</span>
          <p className="break-words font-medium">
            <Link href={rowHref(row)} className="hover:underline">
              {reference}
              {headline}
            </Link>
            {minutes !== null ? (
              <span className={cn('font-normal', muted)}>
                {/* Spec 0069 (AC-2): a stuck offer older than a day says since when, not thousands of minutes. */}
                {row.stuck === true && minutes >= 24 * 60 && row.since
                  ? t('dispatch.attention.stuckSince', { date: f.dateTime(row.since) })
                  : t('dispatch.attention.minutes', { duration: minutesText(minutes, t) })}
              </span>
            ) : null}
          </p>
          {second ? <p className={cn('whitespace-pre-wrap break-words', muted)}>{second}</p> : null}
          {/* Spec 0048 (AC-12): one of two orders offered together to one rider, answered together. */}
          {row.pairedDeliveryId ? (
            <p className="text-muted-foreground" data-testid="attention-pair">
              {/* Row 81: an add on names the job it would ride with. */}
              {row.addOn ? t('dispatch.attention.addOn') : t('dispatch.attention.pair')}{' '}
              {/* agy review of row 80: the short id beside the reference (this repo's AGENTS.md), and the short id
                  alone when the other order has no reference. */}
              <Link href={`/deliveries/${row.pairedDeliveryId}`} className="underline" title={row.pairedDeliveryId}>
                {pairedReference
                  ? `#${pairedReference} · ${shortId(row.pairedDeliveryId)}`
                  : t('dispatch.attention.pairDelivery', { id: shortId(row.pairedDeliveryId) })}
              </Link>
            </p>
          ) : null}
        </div>
        {/* 48 px high on a phone. */}
        <div className="flex flex-wrap items-center gap-2 max-md:[&_:is(a,button)]:min-h-12">
          <RowActions row={row} onDialog={onDialog} />
        </div>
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
  // Spec 0101 (AC-7): the row whose dialog is open, as the server last sent it, and its place. A row can leave the board
  // any 10 seconds (or come back under another kind, which is another id), and would take its dialog and the admin's
  // choice with it. Only one dialog can be open at a time, so one row is enough.
  const [kept, setKept] = useState<{ row: DispatchAttentionRowDto; index: number } | null>(null)
  useEffect(() => {
    if (!kept) return
    const index = rows.findIndex((row) => row.id === kept.row.id)
    const sent = rows[index]
    if (sent && sent !== kept.row) setKept({ row: sent, index })
  }, [rows, kept])
  const left = kept !== null && !rows.some((row) => row.id === kept.row.id)
  const shown = left ? [...rows.slice(0, kept.index), kept.row, ...rows.slice(kept.index)] : rows

  // When a row leaves with the keyboard's place on it (or in its dialog), that place goes to the heading.
  const heading = useRef<HTMLHeadingElement>(null)
  const lastFocused = useRef<Element | null>(null)
  const shownIds = shown.map((row) => row.id).join(' ')
  useEffect(() => {
    const lost = lastFocused.current !== null && !lastFocused.current.isConnected
    if (lost && document.activeElement === document.body) heading.current?.focus({ preventScroll: true })
    if (lost) lastFocused.current = null
  }, [shownIds])

  return (
    <section
      aria-labelledby="attention-title"
      // React passes on the focus of what is inside, the open dialog too.
      onFocus={(event) => {
        lastFocused.current = event.target
      }}
      // Left on purpose (a click elsewhere): forget it. Looked at a moment later, because a browser may also say
      // "blur" for an element that is being taken off the page, and that one must be remembered.
      onBlur={(event) => {
        const element = event.target
        setTimeout(() => {
          const leftIt = element.isConnected && document.activeElement !== element
          if (leftIt && lastFocused.current === element) lastFocused.current = null
        }, 0)
      }}
    >
      <h2 ref={heading} id="attention-title" tabIndex={-1} className="mb-2 text-lg font-semibold focus:outline-none">
        {t('dispatch.attention.title', { number: rows.length + more })}
      </h2>
      {shown.length === 0 ? (
        <p className="flex items-center gap-2 border-y py-8 text-sm text-muted-foreground">
          <CheckCircle aria-hidden="true" className="size-5" />
          {t('dispatch.attention.nothing')}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {shown.map((row, index) => (
            <AttentionRow
              key={row.id}
              row={row}
              nowMs={nowMs}
              // A row lets go only of itself: a slow Assign may close after another row's dialog has opened.
              onDialog={(open) => setKept((now) => (open ? { row, index } : now?.row.id === row.id ? null : now))}
            />
          ))}
        </ul>
      )}
      {more > 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{t('dispatch.attention.more', { number: more })}</p>
      ) : null}
    </section>
  )
}
