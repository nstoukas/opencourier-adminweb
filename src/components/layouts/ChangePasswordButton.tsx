import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Password } from '@phosphor-icons/react'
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
  SidebarMenuButton,
  Spinner,
  useToast,
} from '@/admin-web-components'
import { useChangeOwnPasswordMutation } from '@/api/authApi'
import { errorCode, httpStatus } from '@/api/utils/errorCode'
import { FormBox } from '@/components/forms/FormBox'
import { EMPTY_PAIR, NewPasswordBoxes, wrongBox } from '@/components/forms/NewPasswordBoxes'
import { useServerText } from '@/i18n/useServerText'

/** Spec 0108 (AC-18): your own password, from the menu's foot, for an admin and a dispatcher. */
export function ChangePasswordButton() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // Focus goes back to this button when the dialog closes (adminweb AGENTS.md).
  const buttonRef = useRef<HTMLButtonElement>(null)
  return (
    <>
      <SidebarMenuButton asChild className="h-12 lg:h-8">
        <button ref={buttonRef} type="button" onClick={() => setOpen(true)}>
          <Password />
          <span className="truncate">{t('layout.password.title')}</span>
        </button>
      </SidebarMenuButton>
      {/* Drawn only while open, so what was typed is forgotten with it. */}
      {open ? <ChangePasswordDialog onClose={() => setOpen(false)} returnFocusTo={buttonRef} /> : null}
    </>
  )
}

const ID = 'own-password'

function ChangePasswordDialog({
  onClose,
  returnFocusTo,
}: {
  onClose: () => void
  returnFocusTo: React.RefObject<HTMLElement>
}) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [changePassword, { isLoading }] = useChangeOwnPasswordMutation()
  const [current, setCurrent] = useState('')
  const [pair, setPair] = useState(EMPTY_PAIR)
  const [checked, setChecked] = useState(false)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const wrongCurrent = errorCode(failure?.error) === 'ACCOUNT_WRONG_CURRENT_PASSWORD'
  const failed = t('layout.password.failed')

  const focusBox = (box: 'current' | 'password' | 'again') => document.getElementById(`${ID}-${box}`)?.focus()

  const submit = async (event: React.FormEvent) => {
    // Stop the browser's own form post (a full page reload); we send the request ourselves.
    event.preventDefault()
    if (isLoading) return
    setFailure(null)
    setChecked(true)
    const wrong = current === '' ? 'current' : wrongBox(pair)
    if (wrong) {
      focusBox(wrong)
      return
    }
    try {
      await changePassword({ currentPassword: current, newPassword: pair.password }).unwrap()
      toast({ title: t('layout.password.saved') })
      onClose()
    } catch (error: unknown) {
      setFailure({ error })
      if (errorCode(error) === 'ACCOUNT_WRONG_CURRENT_PASSWORD') focusBox('current')
    }
  }

  return (
    <Dialog open onOpenChange={(next) => (next || isLoading ? null : onClose())}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        {/* noValidate: our own words under each box, not the browser's bubble. */}
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{t('layout.password.title')}</DialogTitle>
            <DialogDescription>{t('layout.password.body')}</DialogDescription>
          </DialogHeader>
          {failure && !wrongCurrent ? (
            <Alert variant="destructive">
              <AlertDescription>
                {httpStatus(failure.error) === 429 ? t('auth.tooMany') : errorText(failure.error, failed)}
              </AlertDescription>
            </Alert>
          ) : null}
          <FormBox
            id={`${ID}-current`}
            type="password"
            autoComplete="current-password"
            readOnly={isLoading}
            label={t('layout.password.current')}
            value={current}
            problem={
              checked && current === ''
                ? t('couriers.add.needed')
                : wrongCurrent
                ? errorText(failure?.error, failed)
                : null
            }
            onChange={(value) => {
              setCurrent(value)
              setFailure(null)
            }}
          />
          <NewPasswordBoxes id={ID} pair={pair} onChange={setPair} checked={checked} readOnly={isLoading} />
          <DialogFooter className="max-md:[&_button]:min-h-12">
            <Button type="button" variant="ghost" disabled={isLoading} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={isLoading} className="aria-disabled:opacity-50">
              {isLoading ? <Spinner className="mr-2" /> : null}
              {t('layout.password.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
