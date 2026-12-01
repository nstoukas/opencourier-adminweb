import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Checkbox,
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
import { useFinishForRiderMutation } from '@/api/deliveriesApi'
import { useServerText } from '@/i18n/useServerText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'
import { athensWallTime, athensWallTimeToIso, proofRules, riderSetOfflineOf } from '../utils/finishForRider'

// The backend's limit on the reason (DeliveryFinishForRiderAdminInput, AC-4).
const REASON_MAX = 500

// Spec 0055 (AC-9): dispatch marks a picked up delivery delivered for a rider whose phone died, so the rider is paid
// as if they had swiped it. The dialog asks why and when, reminds the admin of the delivery's proof rules (a reminder
// only), and sets the rider Offline by default, since a dead phone is the usual reason. The caller shows it only
// in the picked up statuses (canFinishForRider).
// `show` says whether the button belongs on the page now (canFinishForRider). It is a prop rather than the caller's
// condition so an open dialog stays mounted when a refusal's refetch moves the delivery on (review major 2).
export const FinishForRiderDialog: React.FC<{ delivery: DeliveryAdminDto; show: boolean }> = ({ delivery, show }) => {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  // The time field holds Athens wall time (YYYY-MM-DDTHH:mm), filled with now when the dialog opens.
  const [deliveredAt, setDeliveredAt] = useState('')
  // The moment the dialog opened, sent as it is while the field still shows its default: the wall time drops the
  // seconds and cannot name the repeated hour of the October clock change, and the exact moment needs neither.
  const [opened, setOpened] = useState<{ wall: string; iso: string } | null>(null)
  const [setOffline, setSetOffline] = useState(true)
  // The refusal kept as a key or the server's words (src/i18n/shownMessage.ts), so a language switch reaches it.
  const [failure, setFailure] = useState<ShownMessage | null>(null)
  const [offlineNote, setOfflineNote] = useState(false)
  // The opening button: focus goes back to it when the dialog closes (adminweb AGENTS.md gotcha).
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [finishForRider, { isLoading }] = useFinishForRiderMutation()
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language (from its code), else the fallback given.
  const { errorText } = useServerText()

  const rules = proofRules(delivery.dropoffVerification)
  const trimmed = reason.trim()
  const reasonMissing = trimmed.length === 0

  const handleOpenChange = (next: boolean) => {
    if (isLoading) return
    if (next) {
      setReason('')
      const now = new Date()
      const wall = athensWallTime(now)
      setDeliveredAt(wall)
      setOpened({ wall, iso: now.toISOString() })
      setSetOffline(true)
      setFailure(null)
      setOfflineNote(false)
    }
    setOpen(next)
  }

  const handleFinish = async () => {
    setFailure(null)
    setOfflineNote(false)
    const iso = opened && deliveredAt === opened.wall ? opened.iso : athensWallTimeToIso(deliveredAt)
    if (reasonMissing || !iso) {
      setFailure(keyMessage(reasonMissing ? 'deliveries.finishDialog.reasonRequired' : 'deliveries.finishDialog.timeRequired'))
      return
    }
    try {
      await finishForRider({ deliveryId: delivery.id, reason: trimmed, deliveredAt: iso, setRiderOffline: setOffline }).unwrap()
      toast({ title: t('deliveries.finishDialog.done') })
      setOpen(false)
    } catch (error: unknown) {
      // The server's refusal in the reader's language when it has one; else our own sentence, kept as a key.
      const serverWords = errorText(error, '')
      setFailure(serverWords ? textMessage(serverWords) : keyMessage('deliveries.finishDialog.failed'))
      setOfflineNote(riderSetOfflineOf(error))
    }
  }

  if (!show && !open) return null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button ref={triggerRef} type="button" variant="outline" size="sm" className="shrink-0">
          {t('deliveries.finishDialog.button')}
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
          <DialogTitle>{t('deliveries.finishDialog.button')}</DialogTitle>
          <DialogDescription>{t('deliveries.finishDialog.description')}</DialogDescription>
        </DialogHeader>
        {rules.length > 0 ? (
          <div className="text-sm" role="note">
            <p className="font-medium">{t('deliveries.finishDialog.rulesTitle')}</p>
            <ul className="list-disc pl-5 text-muted-foreground">
              {rules.map((rule) => (
                <li key={rule}>{t(`deliveries.finishDialog.rules.${rule}`)}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="finish-reason">{t('deliveries.finishDialog.reason')}</Label>
          <textarea
            id="finish-reason"
            value={reason}
            maxLength={REASON_MAX}
            required
            onChange={(event) => setReason(event.target.value)}
            className="h-20 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="finish-time">{t('deliveries.finishDialog.time')}</Label>
          <Input
            id="finish-time"
            type="datetime-local"
            value={deliveredAt}
            onChange={(event) => setDeliveredAt(event.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="finish-offline"
            checked={setOffline}
            onCheckedChange={(checked) => setSetOffline(checked === true)}
          />
          <label htmlFor="finish-offline" className="text-sm">
            {t('deliveries.finishDialog.setOffline')}
          </label>
        </div>
        {failure ? (
          <div className="text-sm text-destructive" role="alert">
            <p>{showMessage(failure, t)}</p>
            {offlineNote ? <p>{t('deliveries.finishDialog.riderSetOffline')}</p> : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => handleOpenChange(false)}>
            {t('deliveries.finishDialog.keep')}
          </Button>
          <Button type="button" disabled={isLoading || reasonMissing} onClick={handleFinish}>
            {isLoading ? t('deliveries.finishDialog.finishing') : t('deliveries.finishDialog.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
