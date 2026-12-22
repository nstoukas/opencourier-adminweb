import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  useToast,
} from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { useRecordFoodOutcomeMutation } from '@/api/deliveriesApi'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'
import { athensWallTimeToIso } from '../utils/finishForRider'
import { isLongAfterCancel, riderCanStillAnswer } from '../utils/foodOutcome'
import { optionalDateTime } from '../utils/optionalDate'

// The backend's limit on the note (DeliveryFoodOutcomeAdminInput, AC-9).
const NOTE_MAX = 500

type Outcome = 'RETURNED' | 'NOT_RETURNED'
const OUTCOMES: { value: Outcome; labelKey: string }[] = [
  { value: 'RETURNED', labelKey: 'returned' },
  { value: 'NOT_RETURNED', labelKey: 'notReturned' },
]

// Spec 0081 (AC-11): dispatch records what happened to food cancelled after pickup, for a rider who can't, so their
// trip back is paid. With nothing recorded it asks what happened, a note and, for Returned, the time. With Not returned
// recorded it only corrects that to Returned, with a note. The cancellation card shows it for a delivery cancelled
// after pickup.
export const RecordFoodOutcomeDialog: React.FC<{ delivery: DeliveryAdminDto; riderName: string }> = ({
  delivery,
  riderName,
}) => {
  const [open, setOpen] = useState(false)
  // Kept from the moment the dialog opened, so the page's refresh never turns a first answer into a correction while
  // the admin is typing. The server refuses an answer that is no longer the one the admin saw.
  const [correcting, setCorrecting] = useState(false)
  const [riderCanAnswer, setRiderCanAnswer] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [note, setNote] = useState('')
  // Athens wall time (YYYY-MM-DDTHH:mm), empty when the dialog opens: only the admin knows when it was.
  const [returnedAt, setReturnedAt] = useState('')
  // The time the "more than 3 hours" warning was shown for: a second press sends it, another time is asked about anew.
  const [warnedTime, setWarnedTime] = useState<string | null>(null)
  const [failure, setFailure] = useState<ShownMessage | null>(null)
  // After a 409 the same answer can only be refused again, so the confirm button stays off until the dialog closes.
  const [refusedForGood, setRefusedForGood] = useState(false)
  // The opening button: focus goes back to it when the dialog closes (adminweb AGENTS.md gotcha).
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [recordFoodOutcome, { isLoading }] = useRecordFoodOutcomeMutation()
  const { toast } = useToast()
  const { t } = useTranslation()
  const f = useFormat()
  // sentenceText: a refusal's code in the reader's language, else the text given here.
  const { sentenceText } = useServerText()

  const { cancelledAt, foodOutcome } = delivery
  // Only a first Returned has a time: a correction and Not returned take none (AC-6, AC-7).
  const asksTime = !correcting && outcome === 'RETURNED'
  const showLateWarning = asksTime && !failure && warnedTime !== null && warnedTime === returnedAt

  const handleOpenChange = (next: boolean) => {
    if (isLoading) return
    if (next) {
      setCorrecting(foodOutcome === 'NOT_RETURNED')
      setRiderCanAnswer(!foodOutcome && !!cancelledAt && riderCanStillAnswer(cancelledAt, new Date()))
      setOutcome(null)
      setNote('')
      setReturnedAt('')
      setWarnedTime(null)
      setFailure(null)
      setRefusedForGood(false)
    }
    setOpen(next)
  }

  const handleRecord = async () => {
    setFailure(null)
    const answer = correcting ? 'RETURNED' : outcome
    if (!answer) {
      setFailure(keyMessage('deliveries.foodDialog.outcomeRequired'))
      return
    }
    const trimmed = note.trim()
    if (!trimmed) {
      setFailure(keyMessage('deliveries.foodDialog.noteRequired'))
      return
    }
    const happenedAt = asksTime ? athensWallTimeToIso(returnedAt) : null
    if (asksTime && !happenedAt) {
      setFailure(keyMessage('deliveries.foodDialog.timeRequired'))
      return
    }
    if (happenedAt && cancelledAt && isLongAfterCancel(cancelledAt, new Date(happenedAt)) && warnedTime !== returnedAt) {
      setWarnedTime(returnedAt)
      return
    }
    try {
      await recordFoodOutcome({
        deliveryId: delivery.id,
        outcome: answer,
        note: trimmed,
        ...(happenedAt ? { happenedAt } : {}),
        ...(correcting ? { replaces: 'NOT_RETURNED' as const } : {}),
      }).unwrap()
      toast({ title: t('deliveries.foodDialog.done') })
      setOpen(false)
    } catch (error: unknown) {
      const refusal = error as { code?: string; statusCode?: number } | null
      // A refusal whose code has no words here is the backend's plain English, so our own sentence is shown (AC-11).
      const serverWords = sentenceText('error', refusal?.code, null, '')
      setFailure(serverWords ? textMessage(serverWords) : keyMessage('deliveries.foodDialog.failed'))
      setRefusedForGood(refusal?.statusCode === 409)
    }
  }

  // Returned is final, so there is no button; an open dialog stays until it is closed.
  if (foodOutcome === 'RETURNED' && !open) return null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button ref={triggerRef} type="button" variant="outline" size="sm" className="mt-4">
          {t(foodOutcome === 'NOT_RETURNED' ? 'deliveries.foodDialog.correctButton' : 'deliveries.foodDialog.button')}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          triggerRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t(correcting ? 'deliveries.foodDialog.correctTitle' : 'deliveries.foodDialog.title')}</DialogTitle>
          <DialogDescription>{t('deliveries.foodDialog.forRider', { rider: riderName })}</DialogDescription>
        </DialogHeader>
        {riderCanAnswer ? (
          <p className="text-sm text-muted-foreground">{t('deliveries.foodDialog.riderCanAnswer')}</p>
        ) : null}
        {correcting ? null : (
          <fieldset className="space-y-2" aria-label={t('deliveries.foodDialog.title')}>
            {OUTCOMES.map(({ value, labelKey }) => (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="foodOutcome"
                  value={value}
                  checked={outcome === value}
                  onChange={() => setOutcome(value)}
                />
                {t(`deliveries.foodDialog.${labelKey}`)}
              </label>
            ))}
          </fieldset>
        )}
        {asksTime ? (
          <div className="space-y-1">
            <Label htmlFor="food-time">{t('deliveries.foodDialog.time')}</Label>
            <Input
              id="food-time"
              type="datetime-local"
              value={returnedAt}
              aria-describedby="food-time-hint"
              onChange={(event) => setReturnedAt(event.target.value)}
            />
            <p id="food-time-hint" className="text-xs text-muted-foreground">
              {t('deliveries.foodDialog.cancelledAt', { time: optionalDateTime(f, cancelledAt) })}
            </p>
          </div>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="food-note">{t('deliveries.foodDialog.note')}</Label>
          <textarea
            id="food-note"
            value={note}
            maxLength={NOTE_MAX}
            required
            aria-describedby="food-note-hint"
            onChange={(event) => setNote(event.target.value)}
            className="h-20 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p id="food-note-hint" className="text-xs text-muted-foreground">
            {t('deliveries.foodDialog.noteHint')}
          </p>
        </div>
        {failure ? (
          <p className="text-sm text-destructive" role="alert">
            {showMessage(failure, t)}
          </p>
        ) : null}
        {showLateWarning ? (
          <p className="text-sm text-warning-foreground" role="alert">
            {t('deliveries.foodDialog.lateTime')}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => handleOpenChange(false)}>
            {t('deliveries.foodDialog.keep')}
          </Button>
          <Button
            type="button"
            disabled={isLoading || refusedForGood}
            onClick={(event) => {
              // `detail` counts quick clicks in a row: 2 is the second half of a double click. It never confirms the
              // late time, because nobody has read the warning yet.
              if (showLateWarning && event.detail > 1) return
              void handleRecord()
            }}
          >
            {isLoading ? t('deliveries.foodDialog.recording') : t('deliveries.foodDialog.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
