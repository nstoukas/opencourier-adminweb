import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PencilSimple, UserCircle } from '@phosphor-icons/react'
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
  SidebarMenuButton,
  useToast,
} from '@/admin-web-components'
import { useSelector } from 'react-redux'
import { useGetMeQuery, useSetDisplayNameMutation } from '@/api/authApi'
import { selectAccessToken } from '@/modules/auth/slices/authSlice'
import { useServerText } from '@/i18n/useServerText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'

// The backend's limit (ADMIN_DISPLAY_NAME_MAX): the box stops there, and the server refuses longer anyway.
const DISPLAY_NAME_MAX = 60

/**
 * Row 268: the signed in admin's own name, in the sidebar's footer beside the language switch (the place this
 * dashboard already keeps the admin's own account settings). It shows the display name, or the login while none
 * is set; a click opens a small dialog to set it. Audit and history lines then name this admin by it.
 */
export function DisplayNameButton() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const accessToken = useSelector(selectAccessToken)
  // An RTK Query hook: `data` is this admin's own account (GET auth/me), cached and shared. Skipped without a token,
  // so Sign Out's emptied cache is not filled again by this button while the page unmounts.
  const { data: me } = useGetMeQuery(undefined, { skip: !accessToken })
  const [saveDisplayName, { isLoading }] = useSetDisplayNameMutation()
  const { toast } = useToast()
  // errorText: the server's refusal in the reader's language (from its code), else the fallback given.
  const { errorText } = useServerText()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [failure, setFailure] = useState<ShownMessage | null>(null)
  // Focus goes back to the opening button when the dialog closes (adminweb AGENTS.md gotcha).
  const triggerRef = useRef<HTMLButtonElement>(null)

  const displayName = me?.displayName?.trim() || ''
  // The login the records show while no name is set: the email (admins sign in with it).
  const login = me?.email ?? ''

  const handleOpenChange = (next: boolean) => {
    if (isLoading) return
    if (next) {
      setDraft(displayName)
      setFailure(null)
    }
    setOpen(next)
  }

  const handleSave = async () => {
    setFailure(null)
    try {
      await saveDisplayName(draft.trim()).unwrap()
      toast({
        title: draft.trim() ? t('layout.displayName.saved') : t('layout.displayName.cleared'),
      })
      setOpen(false)
    } catch (error: unknown) {
      const serverWords = errorText(error, '')
      setFailure(serverWords ? textMessage(serverWords) : keyMessage('layout.displayName.failed'))
    }
  }

  // Nothing to show until the account is read (a moment after sign in).
  if (!me) return null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* The trigger is a sidebar row, styled like Sign Out below it. `asChild` lends the row's styles to our own
          <button>, which keeps the ref (SidebarMenuButton itself does not pass a ref on). */}
      <SidebarMenuButton asChild className="h-12 lg:h-8">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => handleOpenChange(true)}
          title={t('layout.displayName.edit')}
          aria-label={`${t('layout.displayName.edit')}: ${displayName || login}`}
        >
          <UserCircle />
          <span className="truncate">{displayName || login}</span>
          <PencilSimple className="ml-auto" />
        </button>
      </SidebarMenuButton>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          triggerRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('layout.displayName.title')}</DialogTitle>
          <DialogDescription>{t('layout.displayName.body', { login })}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="display-name">{t('layout.displayName.label')}</Label>
          <Input
            id="display-name"
            value={draft}
            maxLength={DISPLAY_NAME_MAX}
            autoComplete="name"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !isLoading) void handleSave()
            }}
          />
        </div>
        {failure ? (
          <p className="text-sm text-destructive" role="alert">
            {showMessage(failure, t)}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => handleOpenChange(false)}>
            {t('layout.displayName.cancel')}
          </Button>
          <Button type="button" disabled={isLoading} onClick={handleSave}>
            {isLoading ? t('layout.displayName.saving') : t('layout.displayName.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
