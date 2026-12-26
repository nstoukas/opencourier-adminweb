import React, { useState } from 'react'
import Link from 'next/link'
import type { TFunction } from 'i18next'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import {
  Button,
  Input,
  NativeSelect,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin-web-components'
import type { SplitBoxSize, SplitLegAdmin, SplitRequestAdminDto } from '@/backend-admin-sdk'
import {
  useConfirmSplitRequestMutation,
  useGetSplitRequestsQuery,
  useRefuseSplitRequestMutation,
} from '@/api/splitRequestApi'
import { errorCode } from '@/api/utils/errorCode'
import { ListBody } from '@/components/lists/ListBody'
import { PageHeader } from '@/components/layouts/PageHeader'
import { usePageVisible } from '@/hooks/usePageVisible'
import { shortId } from '@/utils/shortId'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { AlreadyAnswered } from './AlreadyAnswered'
import { SPLIT_COUNT_POLL_MS } from './SplitRequestsBadge'

// 48px to press on a phone (spec 0099, AC-2).
const BIG_CONTROLS = 'max-md:[&_button]:min-h-12 max-md:[&_input]:h-12 max-md:[&_select]:h-12'

const SIZES: SplitBoxSize[] = ['SMALL', 'MEDIUM', 'LARGE']

// A box size in the reader's language ("Large", "Μεγάλη"); a size the backend added later reads as it came.
function sizeWord(t: TFunction, size: string): string {
  return t(`splitRequests.size.${size}`, { defaultValue: size })
}

// "2 boxes: Large and Small". Takes `t` (i18next's translate function) because the words carry values.
export function legsWords(legs: SplitLegAdmin[], t: TFunction): string {
  const words = legs.map((leg) => sizeWord(t, leg.boxSize))
  const list =
    words.length > 1
      ? t('splitRequests.listAnd', { first: words.slice(0, -1).join(', '), last: words[words.length - 1] })
      : words.join('')
  // `count` picks the plural form (Greek says "1 κουτί", "2 κουτιά").
  return t('splitRequests.legs', { count: legs.length, list })
}

// Spec 0047 (AC-4): the Split requests queue. A rider at a restaurant found an order that does not fit one box
// and proposed the boxes; confirm as proposed, change the boxes, or refuse ("It fits"). The rider keeps box 1;
// every other box becomes a new delivery paid in full, charged to the restaurant. The rider is paid while
// waiting, so the oldest request leads.
export function SplitRequestsPage() {
  const { t } = useTranslation()
  const pageVisible = usePageVisible()
  const query = useGetSplitRequestsQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: pageVisible ? SPLIT_COUNT_POLL_MS : 0,
  })
  const rows = query.currentData ?? []
  // Row 394: the request someone else answered first, and its refusal.
  const [answered, setAnswered] = useState<{ request: SplitRequestAdminDto; error: unknown } | null>(null)

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('splitRequests.title')}
        description={t('splitRequests.description')}
      />
      {/* Outside ListBody: the list is often empty once the answered row has left it. */}
      {answered ? (
        <AlreadyAnswered
          key={answered.request.id}
          request={answered.request}
          error={answered.error}
          onClose={() => setAnswered(null)}
        />
      ) : null}
      <ListBody
        query={query}
        label={t('splitRequests.title')}
        isEmpty={rows.length === 0}
        empty={t('splitRequests.empty')}
        failed={t('splitRequests.loadFailed')}
      >
        {/* Each row holds what is being typed in it, so it is a component of its own and not DataTable's columns. */}
        <Table stacked aria-label={t('splitRequests.title')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('splitRequests.columns.restaurant')}</TableHead>
              <TableHead>{t('splitRequests.columns.rider')}</TableHead>
              <TableHead>{t('splitRequests.columns.proposed')}</TableHead>
              <TableHead>{t('splitRequests.columns.waiting')}</TableHead>
              <TableHead>{t('splitRequests.columns.answer')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((request) => (
              <SplitRequestRow
                key={request.id}
                request={request}
                onAlreadyAnswered={(error) => setAnswered({ request, error })}
              />
            ))}
          </TableBody>
        </Table>
      </ListBody>
    </div>
  )
}

type SplitRequestRowProps = { request: SplitRequestAdminDto; onAlreadyAnswered: (error: unknown) => void }

function SplitRequestRow({ request, onAlreadyAnswered }: SplitRequestRowProps) {
  const { t } = useTranslation()
  const f = useFormat()
  // errorText: the server's refusal (a 409 "the order changed") in the reader's language, else the fallback.
  const { errorText } = useServerText()
  const [confirm, { isLoading: confirming }] = useConfirmSplitRequestMutation()
  const [refuse, { isLoading: refusing }] = useRefuseSplitRequestMutation()
  // Editing the boxes before confirming (AC-4), and the refusal's optional sentence.
  const [legs, setLegs] = useState<SplitLegAdmin[] | null>(null)
  const [refusing_, setRefusingOpen] = useState(false)
  const [note, setNote] = useState('')
  // The refusal itself, not its words: they are made when it draws, so a language switch reaches it.
  const [problem, setProblem] = useState<{ error: unknown } | null>(null)
  const busy = confirming || refusing

  const answer = async (run: () => Promise<unknown>) => {
    setProblem(null)
    try {
      await run()
    } catch (error) {
      // Someone answered first: this row is about to leave the list, so the page says it instead.
      if (errorCode(error) === 'SPLIT_NOT_OPEN') onAlreadyAnswered(error)
      else setProblem({ error })
    }
  }
  const sendConfirm = () =>
    answer(() => confirm({ id: request.id, ...(legs ? { legs } : {}) }).unwrap())
  const sendRefuse = () => answer(() => refuse({ id: request.id, ...(note.trim() ? { note: note.trim() } : {}) }).unwrap())

  return (
    <TableRow data-testid={`split-request-${request.id}`}>
      <TableCell className="max-md:text-base max-md:font-semibold">
        <div className="font-medium">{request.restaurantName || '—'}</div>
        <Link href={`/deliveries/${request.deliveryId}`} className="font-mono text-xs underline">
          {shortId(request.deliveryId)}
        </Link>
        {request.legNumber && request.legCount ? (
          <div className="text-xs text-muted-foreground">
            {t('splitRequests.leg', { number: request.legNumber, total: request.legCount })}
          </div>
        ) : null}
      </TableCell>
      <TableCell label={t('splitRequests.columns.rider')} empty={!request.courierName}>{request.courierName || '—'}</TableCell>
      <TableCell label={t('splitRequests.columns.proposed')} className={BIG_CONTROLS}>
        <div>{legsWords(request.proposedLegs, t)}</div>
        <div className="text-xs text-muted-foreground">
          {t('splitRequests.sentAs', { size: sizeWord(t, request.currentBoxSize) })}
        </div>
        {legs ? (
          <fieldset className="mt-2 space-y-1" aria-label={t('splitRequests.boxesToConfirm')}>
            {legs.map((leg, index) => (
              <label key={index} className="flex items-center gap-2 text-sm">
                {t('splitRequests.box', { number: index + 1 })}
                <NativeSelect
                  className="h-8 w-auto px-2"
                  value={leg.boxSize}
                  onChange={(event) =>
                    setLegs(legs.map((item, i) => (i === index ? { boxSize: event.target.value as SplitBoxSize } : item)))
                  }
                >
                  {SIZES.map((size) => (
                    <option key={size} value={size}>
                      {sizeWord(t, size)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            ))}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={legs.length >= 4}
                onClick={() => setLegs([...legs, { boxSize: 'SMALL' }])}
              >
                {t('splitRequests.addBox')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={legs.length <= 2}
                onClick={() => setLegs(legs.slice(0, -1))}
              >
                {t('splitRequests.removeBox')}
              </Button>
            </div>
          </fieldset>
        ) : null}
      </TableCell>
      <TableCell label={t('splitRequests.columns.waiting')}>
        {t('common.minutes', { count: request.waitedMinutes })}
        {/* Row 11 review: when the rider may leave the order unsplit, in Athens time. */}
        {request.leaveFrom ? (
          <span className="block text-xs text-muted-foreground">
            {t('splitRequests.mayLeave', { time: f.time(request.leaveFrom) })}
          </span>
        ) : null}
      </TableCell>
      <TableCell className={BIG_CONTROLS}>
        <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={sendConfirm}>
            {legs ? t('splitRequests.splitInto', { number: legs.length }) : t('common.confirm')}
          </Button>
          {legs ? null : (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setLegs(request.proposedLegs)}>
              {t('splitRequests.changeBoxes')}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setRefusingOpen(!refusing_)}>
            {t('splitRequests.itFits')}
          </Button>
        </div>
        {refusing_ ? (
          <div className="space-y-1">
            <label className="block text-xs text-muted-foreground" htmlFor={`note-${request.id}`}>
              {t('splitRequests.noteLabel')}
            </label>
            <Input
              id={`note-${request.id}`}
              className="h-8"
              maxLength={300}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={sendRefuse}>
              {t('splitRequests.refuse')}
            </Button>
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText(problem.error, t('splitRequests.saveFailed'))}
          </p>
        ) : null}
        </div>
      </TableCell>
    </TableRow>
  )
}
