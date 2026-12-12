import React, { useState, useEffect } from 'react'
import { Key } from '@phosphor-icons/react'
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
  Input,
  Label,
  useToast,
} from '@/admin-web-components'
import { useRotatePartnerPasswordMutation } from '@/api/partnersApi'
import { ApiKeyShownOnce } from './ApiKeyShownOnce'
import { useTranslation } from 'react-i18next'
import { useServerText } from '@/i18n/useServerText'

interface RotateCredentialsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  partnerId: string
  partnerName: string
  // The button that opened the dialog: Radix does not give it focus back here, so we do.
  returnFocusTo?: React.RefObject<HTMLElement>
  // Whether the restaurant has an API key now. A password change replaces it (spec 0037), so the
  // first step says so before the admin confirms (row 257). Required, so a new caller cannot
  // forget it and leave the warning silent (row 257 review, nit 2).
  hasApiKey: boolean
}

// Modal dialog for rotating a restaurant's login password.
export const RotateCredentialsDialog: React.FC<RotateCredentialsDialogProps> = ({
  open,
  onOpenChange,
  partnerId,
  partnerName,
  returnFocusTo,
  hasApiKey,
}) => {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, or our own sentence when it gave none.
  const { errorText } = useServerText()
  const [rotatePassword, { isLoading }] = useRotatePartnerPasswordMutation()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  // Words, not a key: the dialog is modal, so the language switch cannot be reached while it shows.
  const [error, setError] = useState<string | null>(null)
  // Spec 0037, AC-1: the restaurant's new API key when the password change replaced one. Shown once,
  // in this dialog, and forgotten when it closes.
  const [newApiKey, setNewApiKey] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setPassword('')
      setConfirmPassword('')
      setError(null)
    }
  }, [open])

  const isValid = password.length >= 8 && password === confirmPassword

  const handleRotate = async () => {
    if (!isValid) return
    setError(null)
    try {
      // The request object, kept so its answer is dropped from the Redux store right after it is read:
      // a key lives only in this dialog's state (AC-13). The hook's own `reset` cannot do it here, as
      // it still holds the render from before this request (Fable review, major).
      const request = rotatePassword({ id: partnerId, password })
      let answer
      try {
        answer = await request.unwrap()
      } finally {
        request.reset()
      }
      if (answer.apiKey) {
        // The restaurant had an API key: it was replaced with the password, so the old one stopped
        // working too. Show the new one instead of closing (spec 0037, AC-13).
        setNewApiKey(answer.apiKey)
        return
      }
      toast({ title: t('partners.password.updated', { name: partnerName }) })
      onOpenChange(false)
    } catch (err: any) {
      setError(errorText(err, t('partners.password.failed')))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // While the new API key is shown, nothing but Done closes the dialog (spec 0037, AC-13).
        if (!next && newApiKey) return
        onOpenChange(next)
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        hideCloseButton={Boolean(newApiKey)}
        // While the new API key is shown, only Done closes the dialog (spec 0037, AC-13).
        onEscapeKeyDown={(event) => {
          if (newApiKey) event.preventDefault()
        }}
        onPointerDownOutside={(event) => {
          if (newApiKey) event.preventDefault()
        }}
        onCloseAutoFocus={(event) => {
          // Forget the key once the dialog has closed. Until then the title stays the same while
          // Radix animates the dialog closed (adminweb AGENTS.md).
          setNewApiKey(null)
          if (returnFocusTo?.current) {
            event.preventDefault()
            returnFocusTo.current.focus()
          }
        }}
      >
        {newApiKey ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('partners.password.keyReplacedTitle', { name: partnerName })}</DialogTitle>
              <DialogDescription>{t('partners.password.keyReplacedDescription')}</DialogDescription>
            </DialogHeader>
            <ApiKeyShownOnce apiKey={newApiKey} onDone={() => onOpenChange(false)} />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('partners.password.title', { name: partnerName })}</DialogTitle>
              <DialogDescription>{t('partners.password.description')}</DialogDescription>
            </DialogHeader>

            {/* Row 257: say the key goes too before the admin confirms, not only after. role="note":
                Alert's own role="alert" is for news, and this sentence is there from the start. */}
            {hasApiKey ? (
              <Alert variant="warning" role="note">
                <Key aria-hidden="true" className="h-4 w-4" />
                <AlertDescription>{t('partners.password.keyWillBeReplaced')}</AlertDescription>
              </Alert>
            ) : null}

            {error ? (
          <div role="alert" className="text-sm text-destructive font-medium">
            {error}
          </div>
        ) : null}

            <div className="space-y-3 py-2">
              <div className="space-y-1">
                <Label htmlFor="new-password">{t('partners.password.newPassword')}</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('partners.password.atLeast8')}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="confirm-password">{t('partners.password.confirmPassword')}</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('partners.password.reenter')}
                />
              </div>

              {password.length > 0 && password.length < 8 ? (
                <p className="text-xs text-amber-600">{t('partners.password.tooShort')}</p>
              ) : null}

              {confirmPassword.length > 0 && password !== confirmPassword ? (
                <p className="text-xs text-destructive">{t('partners.password.mismatch')}</p>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="button" disabled={!isValid || isLoading} onClick={handleRotate}>
                {isLoading ? <Spinner className="mr-2" /> : null}
                {t('partners.password.submit')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
