import { api } from '@/api'
import { useGetDispatchSettingsQuery } from '@/api/configApi'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { closeAllSheets } from '@/modules/shared/slices/sheetManagerSlice'
import {
  Button,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '../../admin-web-components'
import { useAppDispatch } from '../../ui-shared-utils'
import { MagnifyingGlass, SignOut } from '@phosphor-icons/react'
import { disconnectChatLive } from '@/modules/chat/chatLive'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { LanguageSwitch } from '@/i18n/LanguageSwitch'
import { DisplayNameButton } from './DisplayNameButton'
import { ChangePasswordButton } from './ChangePasswordButton'
import { useRole } from '@/modules/auth/role'
import { forgetChosenBeforeSignIn } from '@/i18n/languageChoice'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { isMac } from './GoToPage'
import { isActivePath, navGroupsFor, type NavItem } from './navGroups'

/**
 * The co-op's name, read from the settings both roles may read (spec 0108). Until they load, or if
 * the name is empty, the sidebar says OpenCourier.
 */
export function useCoopName(): string {
  const { data } = useGetDispatchSettingsQuery()
  return data?.coopName?.trim() || 'OpenCourier'
}

// Scrolls the box around the links just enough to show `link`, and nothing else on the page.
function showInMenu(link: HTMLElement) {
  let box = link.parentElement
  while (box && box.scrollHeight <= box.clientHeight) {
    // The menu itself fits: nothing to scroll.
    if (box.dataset.slot === 'sidebar') return
    box = box.parentElement
  }
  if (!box) return
  const linkBox = link.getBoundingClientRect()
  const around = box.getBoundingClientRect()
  if (linkBox.bottom > around.bottom) box.scrollTop += linkBox.bottom - around.bottom
  if (linkBox.top < around.top) box.scrollTop -= around.top - linkBox.top
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const { t } = useTranslation()
  const { setOpenMobile } = useSidebar()
  const link = useRef<HTMLAnchorElement>(null)
  // A new menu starts scrolled to its top, and a page can be opened from elsewhere: bring its link into sight (spec 0098, AC-3).
  // Again when the menu's height changes: on a first load the SOS strips come a moment later and take some of it.
  useEffect(() => {
    const element = link.current
    if (!active || !element) return
    showInMenu(element)
    const menu = element.closest('[data-slot="sidebar"]')
    if (!menu || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => showInMenu(element))
    observer.observe(menu)
    return () => observer.disconnect()
  }, [active])
  return (
    // asChild: the menu button lends its styles to the Link, so the result is one <a>.
    <SidebarMenuButton asChild isActive={active} className={ROW}>
      <Link
        ref={link}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        // Closes the phone's menu also for the page already open, where no change of page would (AC-13).
        onClick={() => setOpenMobile(false)}
      >
        <item.icon />
        <span className="truncate">{t(item.title)}</span>
        {item.badge ? <item.badge /> : null}
      </Link>
    </SidebarMenuButton>
  )
}

// A finger's size in the phone's menu, the compact row beside a page.
const ROW = 'h-12 lg:h-8'

/** The admin's menu: the co-op's name and Go to page, the pages in three groups, then the admin's name, language, Sign out. */
export function AdminSidebar({ onGoToPage }: { onGoToPage: () => void }) {
  const pathname = usePathname() || '/'
  const dispatch = useAppDispatch()
  const coopName = useCoopName()
  const role = useRole()
  // useTranslation gives `t`, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Known only in the browser, so it is read after the first draw.
  const [mac, setMac] = useState(false)
  useEffect(() => setMac(isMac()), [])

  // Sign Out leaves nothing of this session behind for the next person at the same screen.
  // Forgetting the token first unmounts the pages (the sign in guard draws nothing without one),
  // so emptying the cache next does not make them fetch again. The same two steps as the
  // automatic sign out on a 401 (src/api/utils/api.ts), plus closing any open sheet.
  const signOut = () => {
    dispatch(setAccessToken(null))
    // `resetApiState` empties RTK Query's cache: every delivery, courier, restaurant and setting
    // fetched so far is dropped from memory.
    dispatch(api.util.resetApiState())
    dispatch(closeAllSheets())
    // The chat's live connection would keep receiving messages on the sign in page (spec 0034).
    disconnectChatLive()
    // A language picked on the sign in card belongs to the admin who signed in with it, not the next one.
    forgetChosenBeforeSignIn()
  }

  return (
    // Below the SOS strips, and as tall as what they leave (AlertArea).
    <Sidebar className="top-[var(--alerts-height,0px)] h-[calc(100svh_-_var(--alerts-height,0px))]">
      <SidebarHeader className="gap-3 px-2 pb-3 pt-4">
        <div className="flex items-center gap-3 pl-2 pr-10 lg:pr-2">
          {/* The design system's mark: black ink, for white or muted grounds, 48px tall or more. */}
          {/* A plain <img>: next/image on Next 13.5 hands React 18.2 a `fetchPriority` prop it warns about. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/opencourier-sign.png" alt="OpenCourier" width={42} height={48} className="h-12 w-auto shrink-0" />
          <p className="min-w-0 break-words text-sm font-semibold leading-snug">{coopName}</p>
        </div>
        {/* On a phone the bar at the top has this button (AC-13). */}
        <Button
          variant="outline"
          className="hidden w-full justify-start gap-2 px-2 font-normal text-muted-foreground lg:flex"
          aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
          onClick={onGoToPage}
        >
          <MagnifyingGlass className="size-4 shrink-0" />
          <span className="truncate">{t('layout.goToPage.title')}</span>
          <kbd aria-hidden="true" className="ml-auto shrink-0 whitespace-nowrap rounded-sm bg-muted px-1 py-0.5 font-sans text-xs font-medium">
            {mac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </Button>
      </SidebarHeader>

      {/* On a phone on its side the head and foot would leave no room, so there the whole panel scrolls. */}
      <SidebarContent className="gap-3 pb-2 max-lg:[@media(max-height:500px)]:flex-none max-lg:[@media(max-height:500px)]:overflow-visible">
        <nav aria-label={t('layout.mainNav')} className="flex flex-col gap-3">
          {navGroupsFor(role).map((group) => {
            // 'layout.navGroup.runTheDay' -> "nav-runTheDay": the same id in every language.
            const labelId = `nav-${group.label.split('.').pop()}`
            return (
              <SidebarGroup key={group.label} className="py-0">
                <SidebarGroupLabel id={labelId} className="h-6">
                  {t(group.label)}
                </SidebarGroupLabel>
                <SidebarMenu aria-labelledby={labelId} className="gap-0">
                  {group.items.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <NavLink item={item} active={isActivePath(pathname, item.href)} />
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            )
          })}
        </nav>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        {/* Row 268: the admin's own name in records; a click sets it. Its place is kept while the name loads. */}
        <div className="min-h-12 lg:min-h-8">
          <DisplayNameButton />
        </div>
        {/* Spec 0108 (AC-18): your own password. */}
        <ChangePasswordButton />
        <div className="flex items-center justify-between gap-2">
          {/* The language switch (spec 0054, AC-2): Greek or English, saved on this admin's account. */}
          <LanguageSwitch />
          {/* Signing out forgets the token; the sign in guard then sends you to /login. */}
          <SidebarMenuButton onClick={signOut} className={`w-auto ${ROW}`}>
            <SignOut />
            <span>{t('layout.signOut')}</span>
          </SidebarMenuButton>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}
