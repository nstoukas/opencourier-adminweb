import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from '@/admin-web-components'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { focusSection } from './openSection'
import type { SectionId } from './settingSections'

const PATH: string = EAdminRoutes.INSTANCE_CONFIGURATION

// Row 399: with changes not saved, leaving the settings asks first: by the menu, "Go to page" or Back with our own
// question, by a reload or closing the tab with the browser's. `when`: something is not saved; `open`: the open section.
export function LeaveGuard({ when, open }: { when: boolean; open: SectionId | null }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const router = useRouter()
  // Where the reader was going, while the question is open.
  const [target, setTarget] = useState<string | null>(null)
  // True once they chose to leave, so nothing asks twice. A ref keeps a value without redrawing.
  const leaving = useRef(false)

  useEffect(() => {
    if (!when) return
    const ask = (url: string) => {
      // A move between sections stays on this page.
      if (leaving.current || url.split(/[?#]/)[0] === PATH) return
      setTarget(url)
      // Back has already changed the address: put this page's own back.
      if (window.location.pathname !== PATH) {
        // Not with router.push: for the address the router still holds it writes over the entry Back landed on. The object
        // is the one Next keeps with each entry, so Back and Forward still work on it.
        const as = `${PATH}${open ? `#${open}` : ''}`
        const key = Math.random().toString(36).slice(2, 10)
        window.history.pushState({ url: PATH, as, options: { shallow: true, scroll: false }, __N: true, key }, '', as)
      }
      // Next has no way to refuse a page change but to throw here. A text, not an Error, so its error screen stays away.
      throw 'The page change waits for an answer.'
    }
    const unload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return
      event.preventDefault()
      // Older browsers ask only when this is set.
      event.returnValue = ''
    }
    router.events.on('routeChangeStart', ask)
    window.addEventListener('beforeunload', unload)
    return () => {
      router.events.off('routeChangeStart', ask)
      window.removeEventListener('beforeunload', unload)
    }
  }, [when, open, router])

  const leave = () => {
    if (target === null) return
    leaving.current = true
    setTarget(null)
    void router.push(target)
  }

  return (
    <AlertDialog
      open={target !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) setTarget(null)
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          // Radix does not return focus here (adminweb AGENTS.md).
          event.preventDefault()
          if (!leaving.current) focusSection(open)
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t('settings.publicPageEditor.leaveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('settings.page.leaveText')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="max-md:min-h-12">{t('settings.publicPageEditor.keepEditing')}</AlertDialogCancel>
          <Button type="button" variant="destructive" className="max-md:min-h-12" onClick={leave}>
            {t('settings.publicPageEditor.leave')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
