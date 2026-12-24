import { DetailCard } from '@/components/details/DetailCard'
import React, { useRef, useState } from 'react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Textarea,
  useToast,
} from '@/admin-web-components'
import { useDisablePartnerMutation, useEnablePartnerMutation } from '@/api/partnersApi'
import { errorCode } from '@/api/utils/errorCode'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { useTranslation } from 'react-i18next'
import { useServerText } from '@/i18n/useServerText'
import { useIsAdmin } from '@/modules/auth/role'
import { isErasedRestaurant, isLoginErased } from '../partnerErasure'
import { EnableWithEmailDialog } from './EnableWithEmailDialog'

const REASON_MAX = 200

// Spec 0029 (AC-9): what this restaurant can do now, and a representative's Disable and Enable
// (who changed what is PartnerAvailabilityHistoryCard). A disable keeps the restaurant signed in; it only stops new orders.
export function PartnerAvailabilityCard({ partner }: { partner: PartnerAdminDto }) {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, or our own sentence when it gave none.
  const { errorText, sentenceText } = useServerText()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [reason, setReason] = useState('')
  // Words, not a key: the error shows only inside the modal dialog, where the language switch cannot be reached.
  const [error, setError] = useState('')
  const disableButtonRef = useRef<HTMLButtonElement>(null)
  // Row 297: the dialog that asks for a new login email, for a restaurant whose login was erased.
  const [askingEmail, setAskingEmail] = useState(false)
  const enableButtonRef = useRef<HTMLButtonElement>(null)
  const [disablePartner, disableState] = useDisablePartnerMutation()
  const [enablePartner, enableState] = useEnablePartnerMutation()
  const availability = partner.availability
  const disabled = !!availability?.disabledAt
  const trimmed = reason.trim()
  // Spec 0108 (AC-5): a new login email is an admin's to give, so a dispatcher is told to ask one.
  const isAdmin = useIsAdmin()
  const askAdmin = !isAdmin && isLoginErased(partner)

  const handleDisable = async () => {
    if (trimmed.length === 0 || trimmed.length > REASON_MAX) {
      setError(t('partners.availability.reasonRequired', { max: REASON_MAX }))
      return
    }
    setError('')
    try {
      await disablePartner({ id: partner.id, reason: trimmed }).unwrap()
      toast({ title: t('partners.availability.disabledToast', { name: partner.name }) })
      setDialogOpen(false)
    } catch (err: any) {
      setError(errorText(err, t('partners.availability.disableFailed')))
    }
  }

  const handleEnable = async () => {
    try {
      await enablePartner({ id: partner.id }).unwrap()
      toast({ title: t('partners.availability.enabledToast', { name: partner.name }) })
    } catch (err: any) {
      // The page was older than the erase: ask for the email the server wants, instead of only saying so.
      if (errorCode(err) === 'RESTAURANT_NEEDS_EMAIL') {
        if (isAdmin) setAskingEmail(true)
        else toast({ title: t('partners.availability.askAdmin'), variant: 'destructive' })
        return
      }
      toast({ title: errorText(err, t('partners.availability.enableFailed')), variant: 'destructive' })
    }
  }

  return (
    <DetailCard title={t('partners.availability.title')}>
      <p data-testid="availability-state">
        {/* Why it is not taking orders, in the reader's language from its code, else the server's English. */}
        {availability?.acceptingOrders === false
          ? sentenceText(
              'error',
              availability.notAcceptingCode,
              availability.notAcceptingParams,
              availability.notAcceptingReason ?? '',
            )
          : // Row 361: with no pickup address it cannot send an order, whatever its availability.
            t(partner.pickupAddress ? 'partners.availability.accepting' : 'partners.availability.needsPickup')}
      </p>
      {availability?.busyExtraMinutes ? (
        <p>{t('partners.availability.busyMode', { minutes: availability.busyExtraMinutes })}</p>
      ) : null}
      {!isErasedRestaurant(partner) && disabled && isLoginErased(partner) ? (
        <p>{t(askAdmin ? 'partners.availability.askAdmin' : 'partners.availability.loginErased')}</p>
      ) : null}
      {isErasedRestaurant(partner) ? (
        // Nobody to bring back: the server refuses every change (spec 0078, AC-19).
        <p>{t('partners.availability.erased')}</p>
      ) : disabled && askAdmin ? null : disabled ? (
        <Button
          ref={enableButtonRef}
          type="button"
          variant="outline"
          disabled={enableState.isLoading}
          onClick={isLoginErased(partner) ? () => setAskingEmail(true) : handleEnable}
        >
          {t('partners.availability.enable')}
        </Button>
      ) : (
        <Button
          ref={disableButtonRef}
          type="button"
          variant="outline"
          onClick={() => {
            setReason('')
            setError('')
            setDialogOpen(true)
          }}
        >
          {t('partners.availability.disable')}
        </Button>
      )}

      {askingEmail ? (
        <EnableWithEmailDialog
          partner={partner}
          onClose={() => setAskingEmail(false)}
          returnFocusTo={enableButtonRef}
        />
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="sm:max-w-md"
          onCloseAutoFocus={(event) => {
            if (disableButtonRef.current) {
              event.preventDefault()
              disableButtonRef.current.focus()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('partners.availability.dialogTitle', { name: partner.name })}</DialogTitle>
            <DialogDescription>{t('partners.availability.dialogDescription')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="disable-reason">{t('partners.availability.reason')}</Label>
            <Textarea
              id="disable-reason"
              value={reason}
              maxLength={REASON_MAX}
              onChange={(event) => setReason(event.target.value)}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" disabled={disableState.isLoading} onClick={handleDisable}>
              {t('partners.availability.disable')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DetailCard>
  )
}
