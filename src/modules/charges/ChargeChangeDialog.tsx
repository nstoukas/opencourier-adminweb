import React, { useState } from 'react'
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
  Spinner,
  useToast,
} from '@/admin-web-components'
import { usePutBackPartnerChargeMutation, useWaivePartnerChargeMutation } from '@/api/partnerChargeApi'
import { ReasonField, reasonProblem } from '@/components/forms/ReasonField'
import { useServerText } from '@/i18n/useServerText'

export type ChargeChange = 'WAIVE' | 'PUT_BACK'

// Which of the two a charge allows now, or null. The server says whether a put back would be accepted
// (`putBackRefusal`), so no rule about time or who cancelled is copied here.
export function chargeChangeOf(charge: {
  waivedAt?: string | null
  bill?: object | null
  putBackRefusal?: string | null
}): ChargeChange | null {
  if (charge.waivedAt) return charge.putBackRefusal === null ? 'PUT_BACK' : null
  return charge.bill ? null : 'WAIVE'
}

// Spec 0110 (AC-6, AC-7): an admin takes a restaurant's charge back, or puts a waived one back, with a written reason.
// Drawn only while it is open. After a refusal it keeps what was typed and says the server's sentence; the page behind
// it reads its charges again by itself.
export function ChargeChangeDialog({
  change,
  chargeId,
  summary,
  onClose,
  onSaved,
  onCloseAutoFocus,
}: {
  change: ChargeChange
  chargeId: string
  // The charge in words: how much, and what for.
  summary: string
  onClose: () => void
  // Called once it is saved, before the dialog closes.
  onSaved?: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [waive, waiving] = useWaivePartnerChargeMutation()
  const [putBack, puttingBack] = usePutBackPartnerChargeMutation()
  const isLoading = waiving.isLoading || puttingBack.isLoading
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isLoading) return
    setFailure(null)
    setChecked(true)
    if (reasonProblem(reason)) {
      document.getElementById('charge-reason')?.focus()
      return
    }
    try {
      const send = change === 'WAIVE' ? waive : putBack
      await send({ chargeId, reason: reason.trim() }).unwrap()
      toast({ title: t(`charges.waived.${change}.done`) })
      onSaved?.()
      onClose()
    } catch (error: unknown) {
      setFailure({ error })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent
        className="max-h-[90svh] overflow-y-auto max-md:[&_button]:min-h-12 sm:max-w-md"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t(`charges.waived.${change}.title`)}</DialogTitle>
            <DialogDescription>{t(`charges.waived.${change}.description`)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm font-medium [overflow-wrap:anywhere]">{summary}</p>
            <ReasonField id="charge-reason" value={reason} onChange={setReason} checked={checked} readOnly={isLoading} />
            {failure ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(failure.error, t(`charges.waived.${change}.failed`))}</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isLoading} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? <Spinner className="mr-2 h-4 w-4" /> : null}
              {t(`charges.waived.${change}.confirm`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
