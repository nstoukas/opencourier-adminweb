import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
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
import {
  useChangeDashboardLoginRoleMutation,
  useCloseDashboardLoginMutation,
  useReopenDashboardLoginMutation,
  useSetDashboardLoginPasswordMutation,
} from '@/api/dashboardLoginApi'
import type { DashboardLoginAdminDto } from '@/backend-admin-sdk'
import { EMPTY_PAIR, NewPasswordBoxes, wrongBox } from '@/components/forms/NewPasswordBoxes'
import { useServerText } from '@/i18n/useServerText'
import { loginName } from './LoginsPage'

type Props = {
  login: DashboardLoginAdminDto
  onClose: () => void
  // Gives the keyboard's place back to the button that opened it (adminweb AGENTS.md).
  onCloseAutoFocus: (event: Event) => void
}

// Runs one act, says it worked, and closes; or keeps the dialog open with why not.
function useAct(onClose: () => void) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const run = async (act: () => Promise<unknown>, done: string) => {
    setFailure(null)
    try {
      await act()
      toast({ title: done })
      onClose()
    } catch (error: unknown) {
      setFailure({ error })
    }
  }
  const failureAlert = failure ? (
    <Alert variant="destructive">
      <AlertDescription>{errorText(failure.error, t('logins.failed'))}</AlertDescription>
    </Alert>
  ) : null
  return { run, failureAlert }
}

// Spec 0108 (AC-14, AC-16): Close and Change role ask first, in one short sentence.
export function ConfirmLoginDialog({ login, act, onClose, onCloseAutoFocus }: Props & { act: 'close' | 'role' }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [closeLogin, closeState] = useCloseDashboardLoginMutation()
  const [changeRole, roleState] = useChangeDashboardLoginRoleMutation()
  const { run, failureAlert } = useAct(onClose)
  // The role as it was when the question was asked: the page may refresh behind it.
  const [newRole] = useState(login.role === 'ADMIN' ? ('DISPATCHER' as const) : ('ADMIN' as const))
  const isLoading = closeState.isLoading || roleState.isLoading
  const words = { name: loginName(login), role: t(`logins.roles.${newRole}`) }

  const confirm = () =>
    act === 'close'
      ? run(() => closeLogin({ id: login.id }).unwrap(), t('logins.close.done', words))
      : run(() => changeRole({ id: login.id, role: newRole }).unwrap(), t('logins.changeRole.done', words))

  return (
    <AlertDialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      <AlertDialogContent className="max-md:[&_button]:min-h-12" onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(act === 'close' ? 'logins.close.title' : 'logins.changeRole.title', words)}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(act === 'close' ? 'logins.close.body' : `logins.changeRole.body.${newRole}`)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failureAlert}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>{t('common.cancel')}</AlertDialogCancel>
          {/* A plain Button, so the dialog stays open until it is done. */}
          <Button
            variant={act === 'close' ? 'destructive' : 'default'}
            onClick={() => void confirm()}
            disabled={isLoading}
          >
            {isLoading ? <Spinner className="mr-2 h-4 w-4" /> : null}
            {t(act === 'close' ? 'logins.close.submit' : 'logins.changeRole.submit')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// Spec 0108 (AC-15, AC-19): a new password for someone else's login, which also reopens a closed one.
export function LoginPasswordDialog({ login, act, onClose, onCloseAutoFocus }: Props & { act: 'password' | 'reopen' }) {
  const { t } = useTranslation()
  const [setPassword, passwordState] = useSetDashboardLoginPasswordMutation()
  const [reopen, reopenState] = useReopenDashboardLoginMutation()
  const { run, failureAlert } = useAct(onClose)
  const [pair, setPair] = useState(EMPTY_PAIR)
  const [checked, setChecked] = useState(false)
  const isLoading = passwordState.isLoading || reopenState.isLoading
  const words = { name: loginName(login) }

  const submit = (event: React.FormEvent) => {
    // Stop the browser's own form post (a full page reload); we send the request ourselves.
    event.preventDefault()
    if (isLoading) return
    setChecked(true)
    const wrong = wrongBox(pair)
    if (wrong) {
      document.getElementById(`someones-${wrong}`)?.focus()
      return
    }
    const request = act === 'reopen' ? reopen : setPassword
    void run(() => request({ id: login.id, password: pair.password }).unwrap(), t(`logins.${act}.done`, words))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{t(`logins.${act}.title`, words)}</DialogTitle>
            <DialogDescription>{t(`logins.${act}.body`)}</DialogDescription>
          </DialogHeader>
          {failureAlert}
          <NewPasswordBoxes id="someones" pair={pair} onChange={setPair} checked={checked} readOnly={isLoading} />
          <DialogFooter className="max-md:[&_button]:min-h-12">
            <Button type="button" variant="ghost" disabled={isLoading} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={isLoading} className="aria-disabled:opacity-50">
              {isLoading ? <Spinner className="mr-2" /> : null}
              {t(`logins.${act}.submit`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
