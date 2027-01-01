import React, { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Spinner,
  useToast,
} from '@/admin-web-components'
import { useEndDispatchStopMutation, useGetDispatchStopsQuery } from '@/api/dispatchStopApi'
import type { DispatchStopAdminDto } from '@/backend-admin-sdk'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useTranslation } from 'react-i18next'
import { StopCircle } from '@phosphor-icons/react'
import { cn } from '@/ui-shared-utils'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'
import { athensDateTime, athensEnd, reasonWithText, stopOutcome, stoppedSentence } from './dispatchStopDisplay'
import { useAdminLabels } from '@/hooks/useAdminLabels'
import { StopDispatchDialog } from './StopDispatchDialog'

// Who sees this: any admin. It shows whether dispatch is on, the stop on now, and the next one, with
// the buttons to stop, schedule, restart and cancel (spec 0014, AC-9). It stands on the Dispatch page (spec 0101, AC-2).
// `board`: what the board's own answer says about the stop, undefined before its first answer.
export function DispatchPanel({ board }: { board?: { active: boolean; until: string | null } }) {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language; the panel redraws on a switch.
  const { t } = useTranslation()
  // The reader's language, for the weekday and month words of a stop's times.
  const { language } = useFormat()
  // errorText: the server's refusal in the reader's language when it sent a known code, else its own words.
  const { errorText } = useServerText()
  // A stop starts and ends on its own (the backend's minute tick), so the panel asks again every 30 s
  // while the tab is visible, as the deliveries list does.
  const pageVisible = usePageVisible()
  const overview = useGetDispatchStopsQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: pageVisible ? 30_000 : 0,
    // Always asked again on arrival: the answer Deliveries left behind may be older than a stop that began meanwhile.
    refetchOnMountOrArgChange: true,
  })
  // The board asks every 10 s: when its word on the stop changes, ask here at once. Not a shorter beat, which several
  // open boards would push over the server's request limit.
  const boardSays = board ? `${board.active} ${board.until}` : null
  const lastBoardSays = useRef(boardSays)
  const refetch = overview.refetch
  useEffect(() => {
    const before = lastBoardSays.current
    lastBoardSays.current = boardSays
    if (before !== null && boardSays !== null && before !== boardSays) void refetch()
  }, [boardSays, refetch])
  // Row 255: the admins who started, restarted or cancelled each stop in the history, by name.
  const adminLabel = useAdminLabels(
    (overview.data?.history ?? []).flatMap((stop) => [
      stop.createdByUserId,
      stop.cancelledByUserId,
      stop.endedByUserId,
    ]),
  )
  const [endStop, { isLoading: ending }] = useEndDispatchStopMutation()
  // Open and mode are kept apart, so closing the dialog changes only `open`: Radix plays the closing
  // animation with the same title and the same focus target (row 29 review).
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<'now' | 'schedule'>('now')
  const openDialog = (mode: 'now' | 'schedule') => {
    setDialogMode(mode)
    setDialogOpen(true)
  }
  const [historyOpen, setHistoryOpen] = useState(false)
  // Row 263: Restart now asks first. Only open or closed is kept; the stop is read when the admin confirms.
  const [restartOpen, setRestartOpen] = useState(false)
  // A failed restart's words, shown inside the dialog, which stays open (row 263 review). Kept as a key when it is our own
  // sentence, so it is translated when drawn.
  const [restartError, setRestartError] = useState<ShownMessage | null>(null)
  // Whether the last confirm restarted dispatch, read when the dialog closes to pick where focus goes. A ref (useRef)
  // keeps a value between renders without redrawing the panel when it changes.
  const restartedRef = useRef(false)
  const restartRef = useRef<HTMLButtonElement>(null)
  const stopNowRef = useRef<HTMLButtonElement>(null)
  const scheduleRef = useRef<HTMLButtonElement>(null)
  const historyRef = useRef<HTMLButtonElement>(null)
  // Row 402: the scheduled stop the Cancel question is about. Kept apart from open, so its words stay while it closes.
  const [cancelling, setCancelling] = useState<DispatchStopAdminDto | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  // Where the keyboard goes back to: the Cancel button that was pressed, unless its line is gone or about to go.
  const pressedCancelRef = useRef<HTMLButtonElement | null>(null)
  const lineGoneRef = useRef(false)

  const current = overview.data?.current ?? null
  // Only an answer whose last refresh worked decides (spec 0101, AC-2). Without one the board's answer does, and then
  // neither Stop now nor Restart is offered: which stop is on is not known.
  // `error` stays set while the next try runs; `isError` would drop for that moment, and the buttons would blink.
  const failed = overview.error !== undefined
  const stopped = failed ? board?.active === true : current !== null
  // Every scheduled stop, soonest first: a heat circular can cover several days (row 29 review).
  const scheduled = overview.data?.scheduled ?? []

  // A scheduled stop in words: its line in the panel, and the question before it is cancelled.
  const scheduledLine = (stop: DispatchStopAdminDto) =>
    stop.endsAt
      ? t('dispatchStop.panel.scheduledTo', {
          start: athensDateTime(stop.startsAt, language),
          end: athensEnd(stop.startsAt, stop.endsAt, language),
          reason: reasonWithText(t, stop),
        })
      : t('dispatchStop.panel.scheduled', {
          start: athensDateTime(stop.startsAt, language),
          reason: reasonWithText(t, stop),
        })

  // Row 402: Cancel asks first, about the stop whose button was pressed.
  const askCancel = (stop: DispatchStopAdminDto, pressed: HTMLButtonElement) => {
    pressedCancelRef.current = pressed
    lineGoneRef.current = false
    setCancelling(stop)
    setCancelOpen(true)
  }

  // Closing the question while a cancel runs is refused.
  const changeCancelOpen = (open: boolean) => {
    if (!ending) setCancelOpen(open)
  }

  // The confirm in the Cancel dialog. A stop that began or was cancelled while the question was open is left alone:
  // ending a stop that is on would restart dispatch. On a failure the dialog stays open.
  const confirmCancel = async () => {
    if (cancelling && scheduled.some((stop) => stop.id === cancelling.id)) {
      try {
        await endStop({ id: cancelling.id }).unwrap()
      } catch (err: unknown) {
        toast({ title: errorText(err, t('dispatchStop.panel.actionFailed')), variant: 'destructive' })
        return
      }
      toast({ title: t('dispatchStop.panel.cancelled') })
    }
    lineGoneRef.current = true
    setCancelOpen(false)
  }

  // Row 263: the confirm in the Restart dialog. The stop on now is read here, so a stop that ended on its own while the
  // dialog was open is not ended twice. The dialog stays open (its buttons off) until the answer is in; it closes on
  // success and stays open with the error on a failure, so the admin sees that dispatch is still stopped.
  const confirmRestart = async () => {
    setRestartError(null)
    if (current) {
      try {
        await endStop({ id: current.id }).unwrap()
      } catch (err: unknown) {
        const fallback = 'dispatchStop.panel.actionFailed'
        const words = errorText(err, fallback)
        setRestartError(words === fallback ? keyMessage(fallback) : textMessage(words))
        return
      }
      toast({ title: t('dispatchStop.panel.restarted') })
    }
    restartedRef.current = true
    setRestartOpen(false)
  }

  // Opening the dialog starts it clean: no old error, nothing restarted yet. Closing it while a restart runs is refused.
  const changeRestartOpen = (open: boolean) => {
    if (ending) return
    if (open) {
      setRestartError(null)
      restartedRef.current = false
    }
    setRestartOpen(open)
  }

  return (
    <section
      aria-label={t('dispatchStop.panel.label')}
      className={cn(
        'mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between',
        stopped && 'rounded-md border border-destructive/30 bg-destructive-soft p-4',
      )}
    >
      <div className="flex min-w-0 items-start gap-3 text-sm">
        {stopped ? <StopCircle aria-hidden="true" className="size-5 shrink-0 text-destructive" /> : null}
        <div className="min-w-0" aria-live="polite">
          {overview.data === undefined && !failed ? (
            <p className="text-muted-foreground">{t('dispatchStop.panel.loading')}</p>
          ) : failed && board?.active ? (
            <p className="font-medium">
              {t('dispatch.stopped')}
              {'. '}
              {board.until
                ? t('dispatch.until', { time: athensEnd(new Date().toISOString(), board.until, language) })
                : t('dispatch.untilRestart')}
            </p>
          ) : failed ? (
            <p className="text-destructive">{t('dispatchStop.panel.loadFailed')}</p>
          ) : current ? (
            <p className="font-medium">{stoppedSentence(t, language, current)}</p>
          ) : (
            <p className="font-medium">{t('dispatchStop.panel.on')}</p>
          )}
          {scheduled.length > 0 ? (
            <ul className="text-muted-foreground">
              {scheduled.map((stop) => (
                <li key={stop.id}>
                  {scheduledLine(stop)}{' '}
                  <button
                    type="button"
                    className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    disabled={ending}
                    aria-label={t('dispatchStop.panel.cancelStop', { time: athensDateTime(stop.startsAt, language) })}
                    onClick={(event) => askCancel(stop, event.currentTarget)}
                  >
                    {t('dispatchStop.panel.cancel')}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 max-md:[&_button]:min-h-12">
        {failed ? (
          <Button
            // Where the Stop now dialog returns the keyboard's place when the panel failed under it.
            ref={stopNowRef}
            type="button"
            variant="outline"
            // Not `disabled`, which would drop the keyboard's place on every try.
            aria-disabled={overview.isFetching}
            className="aria-disabled:cursor-default aria-disabled:opacity-50"
            onClick={() => {
              if (!overview.isFetching) void refetch()
            }}
          >
            {t('common.tryAgain')}
          </Button>
        ) : overview.data === undefined ? null : current ? (
          <Button ref={restartRef} type="button" disabled={ending} onClick={() => changeRestartOpen(true)}>
            {t('dispatchStop.panel.restartNow')}
          </Button>
        ) : (
          <Button ref={stopNowRef} type="button" variant="destructive" onClick={() => openDialog('now')}>
            {t('dispatchStop.panel.stopNow')}
          </Button>
        )}
        {overview.data ? (
          <>
            <Button ref={scheduleRef} type="button" variant="outline" onClick={() => openDialog('schedule')}>
              {t('dispatchStop.panel.schedule')}
            </Button>
            <Button ref={historyRef} type="button" variant="ghost" onClick={() => setHistoryOpen(true)}>
              {t('dispatchStop.panel.history')}
            </Button>
          </>
        ) : null}
      </div>

      <StopDispatchDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        // After Stop now the button may be gone (Restart now replaces it): focus Schedule instead.
        returnFocusTo={dialogMode === 'schedule' || current ? scheduleRef : stopNowRef}
      />

      {/* Row 263: Restart asks first. */}
      <AlertDialog open={restartOpen} onOpenChange={changeRestartOpen}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            // Radix does not return focus here (adminweb AGENTS.md). After a restart the Restart button is about to go
            // (Stop now replaces it once the list is read again), so focus Schedule, which is always there. Kept
            // stopped: the Restart button is still there.
            event.preventDefault()
            const target = restartedRef.current ? scheduleRef.current : restartRef.current ?? scheduleRef.current
            target?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('dispatchStop.panel.restartTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('dispatchStop.panel.restartDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          {restartError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {showMessage(restartError, t)}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ending}>{t('dispatchStop.panel.keepStopped')}</AlertDialogCancel>
            {/* A plain Button, not Radix's AlertDialogAction, so the dialog stays open until the restart is done. */}
            <Button type="button" onClick={confirmRestart} disabled={ending}>
              {ending ? <Spinner className="mr-2" /> : null}
              {t('dispatchStop.panel.restartNow')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Row 402: Cancel asks first. */}
      <AlertDialog open={cancelOpen} onOpenChange={changeCancelOpen}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            // Radix does not return focus here (adminweb AGENTS.md).
            event.preventDefault()
            const pressed = pressedCancelRef.current
            // `isConnected` is false once the button has left the page (its stop began meanwhile).
            const target = !lineGoneRef.current && pressed?.isConnected ? pressed : scheduleRef.current
            target?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('dispatchStop.panel.cancelTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{cancelling ? scheduledLine(cancelling) : null}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ending}>{t('dispatchStop.panel.keepStop')}</AlertDialogCancel>
            {/* A plain Button, not Radix's AlertDialogAction, so the dialog stays open until the answer is in. */}
            <Button type="button" variant="destructive" onClick={confirmCancel} disabled={ending}>
              {ending ? <Spinner className="mr-2" /> : null}
              {t('dispatchStop.panel.cancelConfirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* The record (spec 0014, AC-8): every stop, who started it and how it ended. */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent
          className="max-h-[80vh] overflow-y-auto sm:max-w-3xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            historyRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('dispatchStop.panel.historyTitle')}</DialogTitle>
          </DialogHeader>
          {(overview.data?.history ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('dispatchStop.panel.noStops')}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 pr-3 font-medium">{t('dispatchStop.panel.columnReason')}</th>
                  <th className="py-2 pr-3 font-medium">{t('dispatchStop.panel.columnFrom')}</th>
                  <th className="py-2 pr-3 font-medium">{t('dispatchStop.panel.columnTo')}</th>
                  <th className="py-2 pr-3 font-medium">{t('dispatchStop.panel.columnBy')}</th>
                  <th className="py-2 font-medium">{t('dispatchStop.panel.columnOutcome')}</th>
                </tr>
              </thead>
              <tbody>
                {(overview.data?.history ?? []).map((stop) => (
                  <tr key={stop.id} className="border-b border-border last:border-b-0">
                    {/* Row 263: with the admin's written reason, when there is one. */}
                    <td className="py-2 pr-3">{reasonWithText(t, stop)}</td>
                    {/* Row 402: a time stays on one line; "Until restarted" may wrap. */}
                    <td className="py-2 pr-3 sm:whitespace-nowrap">{athensDateTime(stop.startsAt, language)}</td>
                    <td className={cn('py-2 pr-3', stop.endsAt && 'sm:whitespace-nowrap')}>
                      {stop.endsAt ? athensDateTime(stop.endsAt, language) : t('dispatchStop.panel.untilRestarted')}
                    </td>
                    {/* Row 255: the admin's email or username; the end of the id only while it loads or is unknown. */}
                    <td
                      className={`py-2 pr-3 ${adminLabel(stop.createdByUserId) ? '' : 'font-mono'}`}
                      title={stop.createdByUserId}
                    >
                      {adminLabel(stop.createdByUserId) ?? stop.createdByUserId.slice(-6)}
                    </td>
                    <td className="py-2">{stopOutcome(t, language, stop, adminLabel)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
