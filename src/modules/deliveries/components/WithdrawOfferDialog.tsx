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
  Label,
  useToast,
} from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { useWithdrawOfferMutation } from '@/api/deliveriesApi'
import { useServerText } from '@/i18n/useServerText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'

// The backend's limit on the reason (DeliveryWithdrawOfferAdminInput).
const REASON_MAX = 300

// The offer as the page showed it when the dialog opened: the rider and the offer time (null for an old untimed
// offer). A poll that brings a newer offer meanwhile must not change which offer the admin asked to withdraw (AC-9).
type SeenOffer = { courierId: string; offeredAt: string | null; inStack: boolean }

function seenOfferOf(delivery: DeliveryAdminDto): SeenOffer | null {
  if (!delivery.matchedCourierId) return null
  // The SDK types offeredAt as a Date; a missing one is an old offer made before offers were timed.
  const offeredAt = delivery.offeredAt ? new Date(delivery.offeredAt).toISOString() : null
  return { courierId: delivery.matchedCourierId, offeredAt, inStack: !!delivery.offerGroupId }
}

// Spec 0058 (AC-9): an admin ends an open offer as their own act. The order goes back to matching, and the rider is
// not offered it again for a while. `show` says whether the button belongs on the page now (an open offer); it is a
// prop so an open dialog stays mounted when its own answer's refetch clears the offer (as FinishForRiderDialog).
export const WithdrawOfferDialog: React.FC<{ delivery: DeliveryAdminDto; show: boolean }> = ({ delivery, show }) => {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [seen, setSeen] = useState<SeenOffer | null>(null)
  // The refusal kept as a key or the server's words (src/i18n/shownMessage.ts), so a language switch reaches it.
  const [failure, setFailure] = useState<ShownMessage | null>(null)
  // The opening button: focus goes back to it when the dialog closes (adminweb AGENTS.md gotcha).
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [withdrawOffer, { isLoading }] = useWithdrawOfferMutation()
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language (from its code), else the fallback given.
  const { errorText } = useServerText()

  const handleOpenChange = (next: boolean) => {
    if (isLoading) return
    if (next) {
      setReason('')
      setFailure(null)
      setSeen(seenOfferOf(delivery))
    }
    setOpen(next)
  }

  const handleWithdraw = async () => {
    if (!seen) return
    setFailure(null)
    const trimmed = reason.trim()
    try {
      await withdrawOffer({
        deliveryId: delivery.id,
        courierId: seen.courierId,
        offeredAt: seen.offeredAt,
        ...(trimmed ? { reason: trimmed } : {}),
      }).unwrap()
      toast({ title: t('deliveries.withdrawDialog.done') })
      setOpen(false)
    } catch (error: unknown) {
      // The server's refusal in the reader's language when it has one; else our own sentence, kept as a key.
      const serverWords = errorText(error, '')
      setFailure(serverWords ? textMessage(serverWords) : keyMessage('deliveries.withdrawDialog.failed'))
      // Review nit: the offer the dialog captured is no longer the open one, so Withdraw stays off until it is reopened.
      if ((error as { code?: unknown } | null)?.code === 'OFFER_NOT_OPEN') setSeen(null)
    }
  }

  if (!show && !open) return null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button ref={triggerRef} type="button" variant="outline" size="sm" className="shrink-0">
          {t('deliveries.withdrawDialog.button')}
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
          <DialogTitle>{t('deliveries.withdrawDialog.title')}</DialogTitle>
          <DialogDescription>{t('deliveries.withdrawDialog.body')}</DialogDescription>
        </DialogHeader>
        {seen?.inStack ? (
          <p className="text-sm text-muted-foreground" role="note">
            {t('deliveries.withdrawDialog.stackNote')}
          </p>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="withdraw-reason">{t('deliveries.withdrawDialog.reason')}</Label>
          <textarea
            id="withdraw-reason"
            value={reason}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
            className="h-20 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {failure ? (
          <p className="text-sm text-destructive" role="alert">
            {showMessage(failure, t)}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => handleOpenChange(false)}>
            {t('deliveries.withdrawDialog.keep')}
          </Button>
          <Button type="button" variant="destructive" disabled={isLoading || !seen} onClick={handleWithdraw}>
            {isLoading ? t('deliveries.withdrawDialog.withdrawing') : t('deliveries.withdrawDialog.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
