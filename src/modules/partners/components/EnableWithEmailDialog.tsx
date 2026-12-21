import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  useToast,
} from '@/admin-web-components'
import { useEnablePartnerMutation } from '@/api/partnersApi'
import { isBadInput } from '@/api/utils/errorCode'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { useServerText } from '@/i18n/useServerText'
import { isValidEmail } from '@/modules/couriers/courierAccountRules'

type Props = {
  partner: PartnerAdminDto
  onClose: () => void
  // The Enable button, which gets focus back when the dialog closes.
  returnFocusTo: React.RefObject<HTMLElement>
}

// Spec 0078 (AC-19), row 297: enabling a restaurant whose login was erased at its request. The new email is saved in the
// step that enables it; the server refuses the enable without one. Rendered only while open, so it always starts empty.
export function EnableWithEmailDialog({ partner, onClose, returnFocusTo }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [enablePartner, { isLoading }] = useEnablePartnerMutation()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  // The button that sets a password is named by its own words, so the two can't drift apart.
  const setPassword = t('partners.details.setNewPassword')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isLoading) return
    if (!isValidEmail(email)) {
      setError(t('partners.availability.newEmailProblem'))
      return
    }
    setError('')
    try {
      const enabled = await enablePartner({ id: partner.id, email: email.trim() }).unwrap()
      // Another admin may have enabled it first, with another email: then this one was not saved, and the page says which.
      const saved = enabled.email?.toLowerCase() === email.trim().toLowerCase()
      toast({
        title: saved
          ? t('partners.availability.enabledSetPassword', { name: partner.name, setPassword })
          : t('partners.availability.enabledOtherEmail', { name: partner.name }),
        variant: saved ? undefined : 'destructive',
      })
      onClose()
    } catch (err: unknown) {
      // The server's own check of an address is stricter than ours, and its answer has no sentence for a person.
      setError(errorText(err, t(isBadInput(err) ? 'partners.availability.newEmailProblem' : 'partners.availability.enableFailed')))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open || isLoading ? null : onClose())}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t('partners.availability.enableTitle', { name: partner.name })}</DialogTitle>
            <DialogDescription>{t('partners.availability.enableDescription', { setPassword })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <Label htmlFor="enable-email">{t('partners.availability.newEmail')}</Label>
            <Input
              id="enable-email"
              type="email"
              autoComplete="off"
              maxLength={255}
              value={email}
              aria-invalid={!!error}
              aria-describedby={error ? 'enable-email-error' : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            {error ? (
              <p id="enable-email-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isLoading} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {t('partners.availability.enable')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
