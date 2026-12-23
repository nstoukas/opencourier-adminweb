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
  Textarea,
  useToast,
} from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { useLazyGetDeliveryQuery, useWithdrawOfferMutation } from '@/api/deliveriesApi'
import { useServerText } from '@/i18n/useServerText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'

// The backend's limit on the reason (DeliveryWithdrawOfferAdminInput).
const REASON_MAX = 300

// The offer as the page showed it when the dialog opened: the rider and the offer time (null for an old untimed
// offer). A poll that brings a newer offer meanwhile must not change which offer the admin asked to withdraw (AC-9).
// Spec 0069 (AC-4): `riderHasJob` disables the Offline tick (the server would refuse it, RIDER_HAS_JOB).
type SeenOffer = { courierId: string; offeredAt: string | null; inStack: boolean; riderHasJob: boolean }

function seenOfferOf(delivery: DeliveryAdminDto): SeenOffer | null {
  // An offer taken meanwhile (a rider's id on it) is no open offer.
  if (!delivery.matchedCourierId || delivery.courierId) return null
  // The SDK types offeredAt as a Date; a missing one is an old offer made before offers were timed.
  const offeredAt = delivery.offeredAt ? new Date(delivery.offeredAt).toISOString() : null
  return {
    courierId: delivery.matchedCourierId,
    offeredAt,
    inStack: !!delivery.offerGroupId,
    riderHasJob: delivery.offeredRiderHasJob === true,
  }
}

// Spec 0058 (AC-9): an admin ends an open offer as their own act. The order goes back to matching, and (spec 0069) the
// rider is never offered it again. `show` says whether the button belongs on the page now (an open offer); it is a prop so
// an open dialog stays mounted when its own answer's refetch clears the offer (as FinishForRiderDialog).
// Spec 0069 (AC-3, AC-5): from the board or a rider's page it gets only `deliveryId` and loads the delivery when it opens,
// so the page never needs the offer's exact time; the delivery page passes the `delivery` it already holds.
// `expectedCourierId` (review): from the board or a rider's page, the rider the page showed the offer to. If the loaded
// offer is to someone else (the old one ended and matching offered it on), the dialog says so and never withdraws it.
export const WithdrawOfferDialog: React.FC<{
  deliveryId: string
  delivery?: DeliveryAdminDto
  expectedCourierId?: string
  show: boolean
  // The Dispatch board keeps a row on screen while its dialog is open (spec 0101, AC-7).
  onOpenChange?: (open: boolean) => void
}> = ({ deliveryId, delivery, expectedCourierId, show, onOpenChange }) => {
  const [open, setOpenState] = useState(false)
  const setOpen = (next: boolean) => {
    setOpenState(next)
    onOpenChange?.(next)
  }
  const [reason, setReason] = useState('')
  const [seen, setSeen] = useState<SeenOffer | null>(null)
  // Spec 0069 (AC-4): also set the rider Offline (off by default).
  const [setOffline, setSetOffline] = useState(false)
  const [loadDelivery, { isFetching: isLoadingOffer }] = useLazyGetDeliveryQuery()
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
      setSetOffline(false)
      if (delivery) {
        setSeen(seenOfferOf(delivery))
      } else {
        // The offer as it is now, read when the dialog opens (spec 0069).
        setSeen(null)
        loadDelivery({ id: deliveryId })
          .unwrap()
          .then((loaded) => {
            const offer = seenOfferOf(loaded)
            // No open offer, or one to another rider than the page showed: say so, keep Withdraw off.
            if (!offer || (expectedCourierId && offer.courierId !== expectedCourierId)) {
              setSeen(null)
              setFailure(keyMessage('deliveries.withdrawDialog.offerChanged'))
              return
            }
            setSeen(offer)
          })
          .catch(() => setFailure(keyMessage('deliveries.withdrawDialog.failed')))
      }
    }
    setOpen(next)
  }

  const handleWithdraw = async () => {
    if (!seen) return
    setFailure(null)
    const trimmed = reason.trim()
    const offline = setOffline && !seen.riderHasJob
    try {
      const answer = await withdrawOffer({
        deliveryId,
        courierId: seen.courierId,
        offeredAt: seen.offeredAt,
        ...(trimmed ? { reason: trimmed } : {}),
        ...(offline ? { setRiderOffline: true } : {}),
      }).unwrap()
      // Spec 0069 (AC-4): the withdraw stands even when the Offline step failed; say so.
      toast({
        title:
          offline && !answer.riderSetOffline
            ? t('deliveries.withdrawDialog.doneNotOffline')
            : t('deliveries.withdrawDialog.done'),
      })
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
        {isLoadingOffer ? (
          <p className="text-sm text-muted-foreground">{t('deliveries.withdrawDialog.loading')}</p>
        ) : null}
        {seen?.inStack ? (
          <p className="text-sm text-muted-foreground" role="note">
            {setOffline ? t('deliveries.withdrawDialog.stackNoteOffline') : t('deliveries.withdrawDialog.stackNote')}
          </p>
        ) : null}
        {/* Spec 0069 (AC-4): for a phone that seems dead. Disabled while the rider holds a job. */}
        {seen ? (
          <div className="space-y-1">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={setOffline && !seen.riderHasJob}
                disabled={seen.riderHasJob || isLoading}
                aria-describedby={seen.riderHasJob ? 'withdraw-has-job' : undefined}
                onChange={(event) => setSetOffline(event.target.checked)}
                className="size-4"
              />
              {t('deliveries.withdrawDialog.offlineTick')}
            </label>
            {seen.riderHasJob ? (
              <p id="withdraw-has-job" className="text-sm text-muted-foreground">
                {t('deliveries.withdrawDialog.hasJobNote')}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="withdraw-reason">{t('deliveries.withdrawDialog.reason')}</Label>
          <Textarea
            id="withdraw-reason"
            value={reason}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
            className="h-20 resize-none"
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
