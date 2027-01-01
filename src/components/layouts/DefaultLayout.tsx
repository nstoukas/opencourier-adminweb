import { Button, SidebarInset, SidebarProvider, SidebarTrigger, useSidebar } from '../../admin-web-components'
import { cn } from '../../ui-shared-utils'
import { usePathname } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { AdminSidebar, useCoopName } from './AdminSidebar'
import { GoToPageLater } from './GoToPageLater'
import { useGoToPageKeys } from './goToPageKeys'
import { activeNavItem } from './navGroups'
import { useRole } from '@/modules/auth/role'
import { SosAlerts } from '@/modules/sos/SosAlerts'
import { ChatLive } from '@/modules/chat/ChatLive'
import { WeatherSupplementLine } from '@/modules/weather-supplement/WeatherSupplementLine'

interface DefaultLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  // The page is exactly one screen tall and its own parts scroll (Messages, spec 0034), instead of the
  // whole page growing with its content. At every width: below 1024 px too, or an open conversation
  // pushed its box below the screen (verify run, 2026-11-18).
  fillViewport?: boolean
}

/**
 * The shell every signed in admin page sits in: the sidebar on the left and the page in
 * `<main>` beside it. Each page starts its content with a PageHeader (its h1 and action).
 * Below 1024px the sidebar becomes a sheet, opened from a slim bar at the top.
 */
export function DefaultLayout({ children, className, fillViewport = false }: DefaultLayoutProps) {
  const { t } = useTranslation()
  const [goToPageOpen, setGoToPageOpen] = useState(false)
  const openGoToPage = () => setGoToPageOpen(true)
  useGoToPageKeys(openGoToPage)
  return (
    // One box around the strips and the page, so the strips can stay in sight down to the page's end.
    <div>
      {/* Hidden until a keyboard user presses Tab, then the first thing on the page. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-[calc(var(--alerts-height,0px)_+_1rem)] focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        {t('layout.skipToContent')}
      </a>
      <AlertArea />
      <SidebarProvider className="min-h-[calc(100svh_-_var(--alerts-height,0px))]">
        <AdminSidebar onGoToPage={openGoToPage} />
        <CloseSheetOnNavigation />
        <SidebarInset
          className={fillViewport ? 'h-[calc(100svh_-_var(--alerts-height,0px))] overflow-hidden' : undefined}
        >
          <MobileBar onGoToPage={openGoToPage} pageScrolls={!fillViewport} />
          {/* The chat's live connection and message sound (spec 0034, chat). Draws nothing. */}
          <ChatLive />
          {/* Spec 0112 (AC-20): on every page while the harsh weather supplement is on. */}
          <WeatherSupplementLine />
          <div className={cn('flex-1 px-4 pb-12 pt-6 lg:px-8', fillViewport && 'min-h-0', className)}>{children}</div>
        </SidebarInset>
      </SidebarProvider>
      <GoToPageLater open={goToPageOpen} onOpenChange={setGoToPageOpen} />
    </div>
  )
}

/**
 * Riders' SOS on every page, over menu and page and always in sight (specs 0022 AC-8, 0098 AC-14 to AC-17). Its height is
 * written into one CSS variable that the menu, the phone's bar and a page of one screen's height subtract. The variable is
 * on the document: it outlives a frame that is made anew (after sign in, or around a refused page), so nothing jumps.
 */
function AlertArea() {
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = area.current
    // A ResizeObserver calls back when the element's size changes, for example when a strip comes or goes.
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      // Not `offsetHeight`, which is rounded: half a pixel would show as a line or a tiny scroll.
      const { height } = element.getBoundingClientRect()
      document.documentElement.style.setProperty('--alerts-height', `${height}px`)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return (
    // 9rem is three strips: on a phone on its side 40% of the screen can be less.
    <div ref={area} className="sticky top-0 z-20 max-h-[max(40svh,9rem)] overflow-y-auto bg-background">
      <SosAlerts />
    </div>
  )
}

// The bar above the page below 1024px: the menu button, the page's name and Go to page.
// `pageScrolls` is false on a page of one screen's height: nothing scrolls past the bar there, and its box already starts
// below the strips, so sticking lower would push the bar over the page.
function MobileBar({ onGoToPage, pageScrolls }: { onGoToPage: () => void; pageScrolls: boolean }) {
  const { t } = useTranslation()
  const coopName = useCoopName()
  const page = activeNavItem(usePathname() || '/', useRole())

  return (
    <div
      className={cn(
        'z-10 flex h-14 shrink-0 items-center gap-1 border-b bg-background px-1 lg:hidden',
        pageScrolls && 'sticky top-[var(--alerts-height,0px)]',
      )}
    >
      <SidebarTrigger className="size-12" />
      <span className="min-w-0 flex-1 truncate font-semibold">{page ? t(page.title) : coopName}</span>
      <Button variant="ghost" size="icon-xl" aria-label={t('layout.goToPage.title')} onClick={onGoToPage}>
        <MagnifyingGlass className="size-5" />
      </Button>
    </div>
  )
}

// After you pick a page in the sheet, the sheet closes so you see the page you opened.
function CloseSheetOnNavigation() {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, setOpenMobile])
  return null
}
