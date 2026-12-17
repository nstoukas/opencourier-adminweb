import { api } from '@/api'
import { useGetInstanceConfigQuery } from '@/api/configApi'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { closeAllSheets } from '@/modules/shared/slices/sheetManagerSlice'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '../../admin-web-components'
import { useAppDispatch } from '../../ui-shared-utils'
// `import type` brings in only a type (erased at build time); Phosphor's `Icon` is the type of
// any icon component, renamed so it is not mistaken for a component itself.
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { ArrowsSplit, CalendarBlank, ClipboardText, ChatCircle, Coins, GearSix, MapPin, Megaphone, Moped, NotePencil, Package, Scales, ShieldCheck, SignOut, Siren, Storefront, Timer, WarningCircle } from '@phosphor-icons/react'
import { MessagesBadge } from '@/modules/chat/MessagesBadge'
import { PrivacyBadge } from '@/modules/privacy/PrivacyBadge'
import { ReviewsBadge } from '@/modules/reviews/ReviewsBadge'
import { DataRequestsBadge } from '@/modules/privacy/requests/DataRequestsBadge'
import { SplitRequestsBadge } from '@/modules/split-requests/SplitRequestsBadge'
import { disconnectChatLive } from '@/modules/chat/chatLive'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { LanguageSwitch } from '@/i18n/LanguageSwitch'
import { DisplayNameButton } from './DisplayNameButton'
import { forgetChosenBeforeSignIn } from '@/i18n/languageChoice'
import { usePathname } from 'next/navigation'

type NavItem = {
  // A key in the language files (layout.nav.*), translated when drawn.
  title: string
  icon: PhosphorIcon
  href: string
  // Drawn after the title, such as Messages' unread count.
  badge?: () => JSX.Element | null
}

type NavGroup = {
  // A key in the language files (layout.navGroup.*); its last part also names the group's id.
  label: string
  items: NavItem[]
}

// The redesign's three groups, holding today's pages. Dispatch joined "Run the day" with row 90 and
// Messages with row 111; Instance Configuration became Settings in row 87.
const NAV_GROUPS: NavGroup[] = [
  {
    label: 'layout.navGroup.runTheDay',
    items: [
      // The live board (spec 0034).
      { title: 'layout.nav.dispatch', icon: MapPin, href: EAdminRoutes.HOME },
      { title: 'layout.nav.deliveries', icon: Package, href: EAdminRoutes.DELIVERIES },
      // Dispatch's chat with riders and restaurants, with its count of unread threads (spec 0034, AC-2).
      { title: 'layout.nav.messages', icon: ChatCircle, href: EAdminRoutes.CHAT, badge: MessagesBadge },
      // Riders' SOS incidents (spec 0022).
      { title: 'layout.nav.sos', icon: Siren, href: EAdminRoutes.SOS },
      // Wrong or missing products (spec 0032).
      { title: 'layout.nav.productReports', icon: WarningCircle, href: EAdminRoutes.PRODUCT_REPORTS },
      // Orders that do not fit one box, with the count waiting for an answer (spec 0047, AC-4).
      { title: 'layout.nav.splitRequests', icon: ArrowsSplit, href: EAdminRoutes.SPLIT_REQUESTS, badge: SplitRequestsBadge },
    ],
  },
  {
    label: 'layout.navGroup.people',
    items: [
      { title: 'layout.nav.couriers', icon: Moped, href: EAdminRoutes.COURIERS },
      { title: 'layout.nav.restaurants', icon: Storefront, href: EAdminRoutes.PARTNERS },
    ],
  },
  {
    label: 'layout.navGroup.coop',
    items: [
      { title: 'layout.nav.settings', icon: GearSix, href: EAdminRoutes.INSTANCE_CONFIGURATION },
      // What is erased on its own, with a mark when an erasing job has stopped (spec 0078, AC-12). High in the
      // group, so the mark is on screen without scrolling the menu.
      { title: 'layout.nav.privacy', icon: ShieldCheck, href: EAdminRoutes.PRIVACY, badge: PrivacyBadge },
      // People's requests about their data, counted while any is due within 7 days or overdue (spec 0078, AC-13).
      { title: 'layout.nav.dataRequests', icon: ClipboardText, href: EAdminRoutes.DATA_REQUESTS, badge: DataRequestsBadge },
      // The co-op's weekly shift slots (spec 0026).
      { title: 'layout.nav.shiftSlots', icon: CalendarBlank, href: EAdminRoutes.SHIFT_SLOTS },
      // What each restaurant owes, billed by hand (spec 0036).
      { title: 'layout.nav.charges', icon: Coins, href: EAdminRoutes.CHARGES },
      // Riders' review requests, with the count still open (spec 0038, AC-5).
      { title: 'layout.nav.reviews', icon: Scales, href: EAdminRoutes.REVIEWS, badge: ReviewsBadge },
      // Complaints both ways, each decided by a person (spec 0052). No badge or count.
      { title: 'layout.nav.complaints', icon: Megaphone, href: EAdminRoutes.COMPLAINTS },
      // Riders' notes about places, flagged ones first (spec 0053). No badge or count.
      { title: 'layout.nav.addressNotes', icon: NotePencil, href: EAdminRoutes.ADDRESS_NOTES },
      // The co-op's totals only (spec 0040); one rider's time worked is on that rider's page.
      { title: 'layout.nav.timeWorked', icon: Timer, href: EAdminRoutes.TIME_WORKED },
    ],
  },
]

// True when `pathname` is the link's page or a page under it ("/deliveries/abc" is under
// Deliveries). Dispatch ("/") only matches itself, or every page would light it up.
export function isActivePath(pathname: string, href: string): boolean {
  const path = pathname.replace(/\/$/, '')
  const target = href.replace(/\/$/, '')
  if (path === target) return true
  if (target === '') return false
  return path.startsWith(`${target}/`)
}

/**
 * The co-op's name, read from the instance settings (`details.name`). Until they load, or if
 * the name is empty, the sidebar says OpenCourier.
 */
export function useCoopName(): string {
  const { data } = useGetInstanceConfigQuery({})
  // `details` is typed as a plain `object`, so we say which field we read and that it may be missing.
  const name = (data?.details as { name?: string } | null | undefined)?.name?.trim()
  return name || 'OpenCourier'
}

/** The admin's left navigation: the co-op's mark and name, today's pages in three groups, Sign Out. */
export function AdminSidebar() {
  const pathname = usePathname() || '/'
  const dispatch = useAppDispatch()
  const coopName = useCoopName()
  // useTranslation gives `t`, which looks a key up in the reader's language.
  const { t } = useTranslation()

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
    <Sidebar>
      <SidebarHeader className="gap-3 px-4 pb-2 pt-4">
        {/* The design system's mark: black ink, for white or muted grounds, 48px tall or more. */}
        {/* A plain <img>: next/image on Next 13.5 hands React 18.2 a `fetchPriority` prop it warns about. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/opencourier-sign.png" alt="OpenCourier" width={42} height={48} className="h-12 w-auto self-start" />
        <p className="text-sm font-semibold leading-snug">{coopName}</p>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label={t('layout.mainNav')}>
          {NAV_GROUPS.map((group) => {
            // 'layout.navGroup.runTheDay' -> "nav-runTheDay": the same id in every language.
            const labelId = `nav-${group.label.split('.').pop()}`
            return (
              <SidebarGroup key={group.label}>
                <SidebarGroupLabel id={labelId}>{t(group.label)}</SidebarGroupLabel>
                <SidebarMenu aria-labelledby={labelId}>
                  {group.items.map((item) => {
                    const active = isActivePath(pathname, item.href)
                    return (
                      <SidebarMenuItem key={item.href}>
                        {/* asChild: the menu button lends its styles to the Link, so the result is one <a>. */}
                        <SidebarMenuButton asChild isActive={active}>
                          <Link href={item.href} aria-current={active ? 'page' : undefined}>
                            <item.icon />
                            <span>{t(item.title)}</span>
                            {item.badge ? <item.badge /> : null}
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroup>
            )
          })}
        </nav>
      </SidebarContent>

      <SidebarFooter className="pb-4">
        {/* The language switch (spec 0054, AC-2): Greek or English, saved on this admin's account. */}
        <LanguageSwitch className="mx-2 self-start" />
        <SidebarMenu>
          {/* Row 268: the admin's own name in records; a click sets it. */}
          <SidebarMenuItem>
            <DisplayNameButton />
          </SidebarMenuItem>
          <SidebarMenuItem>
            {/* Signing out forgets the token; the sign in guard then sends you to /login. */}
            <SidebarMenuButton onClick={signOut}>
              <SignOut />
              <span>{t('layout.signOut')}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
