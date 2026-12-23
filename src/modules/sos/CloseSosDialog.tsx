import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Spinner,
  Textarea,
  useToast,
} from '@/admin-web-components'
import { useCloseSosMutation } from '@/api/sosApi'
import type { SosOutcome } from '@/backend-admin-sdk'
import { ChoiceRows } from '@/components/ChoiceRows'
import { useServerText } from '@/i18n/useServerText'
import { SOS_NOTE_MAX, SOS_OUTCOMES, outcomeLabel } from './sosDisplay'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  incidentId: string
  riderName: string
  // Still active: closing it also stops the rider's phone sharing its position.
  active: boolean
  // How the rider ended it, if they did ("I'm safe" or "False alarm"): the outcome starts there.
  // Otherwise the admin must choose one (row 73 review: no outcome is recorded that nobody chose).
  riderOutcome: SosOutcome | null
  // The button that opened the dialog; focus goes back to it on close (adminweb AGENTS.md).
  returnFocusTo: React.RefObject<HTMLElement>
}

// Spec 0022 (AC-10): an admin closes an SOS with what happened and an optional note. The close
// records who and when; if the SOS was still active, the rider's phone stops sharing and the rider
// can be offered work again.
export function CloseSosDialog({
  open,
  onOpenChange,
  incidentId,
  riderName,
  active,
  riderOutcome,
  returnFocusTo,
}: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [closeSos, { isLoading }] = useCloseSosMutation()
  // '' while nothing is chosen yet: pressing Close SOS then says so.
  const [outcome, setOutcome] = useState<SosOutcome | ''>(riderOutcome ?? '')
  const [note, setNote] = useState('')
  // Close SOS was pressed with nothing chosen, or a note too long.
  const [checked, setChecked] = useState(false)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  useEffect(() => {
    if (open) {
      setOutcome('')
      setNote('')
      setChecked(false)
      setFailure(null)
    }
  }, [open])
  // Starts from how the rider ended it. When they end it while this dialog is open, a choice already made stays.
  useEffect(() => {
    if (open && riderOutcome) setOutcome((chosen) => chosen || riderOutcome)
  }, [open, riderOutcome])

  const tooLong = note.length > SOS_NOTE_MAX

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isLoading) return
    setFailure(null)
    setChecked(true)
    if (outcome === '' || tooLong) {
      document.getElementById(outcome === '' ? `sos-outcome-${SOS_OUTCOMES[0]}` : 'sos-note')?.focus()
      return
    }
    try {
      await closeSos({ id: incidentId, outcome, note: note.trim() === '' ? null : note.trim() }).unwrap()
      toast({ title: t('sos.close.done') })
      onOpenChange(false)
    } catch (err: unknown) {
      // The backend names what is wrong ("This SOS has already been closed."), shown when drawn.
      setFailure({ error: err })
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && isLoading) return
        onOpenChange(next)
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t('sos.close.title', { name: riderName })}</DialogTitle>
            <DialogDescription>
              {active ? t('sos.close.activeDescription') : t('sos.close.endedDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <ChoiceRows
              id="sos-outcome"
              label={t('sos.close.whatHappened')}
              options={SOS_OUTCOMES.map((value) => ({ value, label: outcomeLabel(value, t) }))}
              value={outcome}
              onChange={setOutcome}
              problem={checked && outcome === '' ? t('sos.close.chooseProblem') : null}
              disabled={isLoading}
            />
            <div className="space-y-2">
              <Label htmlFor="sos-note">{t('sos.close.note')}</Label>
              <Textarea
                id="sos-note"
                value={note}
                rows={4}
                readOnly={isLoading}
                aria-describedby={tooLong ? 'sos-note-problem sos-note-count' : 'sos-note-count'}
                aria-invalid={tooLong}
                onChange={(e) => setNote(e.target.value)}
              />
              <p id="sos-note-count" className={tooLong ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {`${note.length} / ${SOS_NOTE_MAX}`}
              </p>
              {tooLong ? (
                <p id="sos-note-problem" className="text-sm text-destructive">
                  {t('sos.close.noteTooLong', { max: SOS_NOTE_MAX })}
                </p>
              ) : null}
            </div>
            {failure ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(failure.error, t('sos.close.failed'))}</AlertDescription>
              </Alert>
            ) : null}
          </div>

          <DialogFooter className="max-md:[&_button]:min-h-12">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? <Spinner className="mr-2 h-4 w-4" /> : null}
              {t('sos.details.close')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
