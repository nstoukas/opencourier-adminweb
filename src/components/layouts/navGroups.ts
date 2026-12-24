import type { DashboardRole } from '@/backend-admin-sdk'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { MessagesBadge } from '@/modules/chat/MessagesBadge'
import { PrivacyBadge } from '@/modules/privacy/PrivacyBadge'
import { DataRequestsBadge } from '@/modules/privacy/requests/DataRequestsBadge'
import { ReviewsBadge } from '@/modules/reviews/ReviewsBadge'
import { SplitRequestsBadge } from '@/modules/split-requests/SplitRequestsBadge'
// `import type` brings in only a type (erased at build time); Phosphor's `Icon` is the type of
// any icon component, renamed so it is not mistaken for a component itself.
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { ArrowsSplit, CalendarBlank, ClipboardText, ChatCircle, ClockCounterClockwise, Coins, GearSix, Key, MapPin, Megaphone, Moped, NotePencil, Package, Scales, ShieldCheck, Siren, Storefront, Timer, WarningCircle } from '@phosphor-icons/react'

export type NavItem = {
  // A key in the language files (layout.nav.*), translated when drawn.
  title: string
  icon: PhosphorIcon
  href: string
  // Drawn after the title in the menu, such as Messages' unread count.
  badge?: () => JSX.Element | null
}

type NavGroup = {
  // A key in the language files (layout.navGroup.*); its last part also names the group's id.
  label: string
  items: NavItem[]
}

/**
 * Every page an admin can go to, in the order of the menu (spec 0098, AC-1). The menu, "Go to page" and the phone's bar all
 * read this one list (navGroupsFor), so a page is never in one and missing from another.
 */
export const NAV_GROUPS: NavGroup[] = [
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
      // The co-op's weekly shift slots (spec 0026).
      { title: 'layout.nav.shiftSlots', icon: CalendarBlank, href: EAdminRoutes.SHIFT_SLOTS },
      // Complaints both ways, each decided by a person (spec 0052). No badge or count.
      { title: 'layout.nav.complaints', icon: Megaphone, href: EAdminRoutes.COMPLAINTS },
      // Riders' review requests, with the count still open (spec 0038, AC-5).
      { title: 'layout.nav.reviews', icon: Scales, href: EAdminRoutes.REVIEWS, badge: ReviewsBadge },
      // Riders' notes about places, flagged ones first (spec 0053). No badge or count.
      { title: 'layout.nav.addressNotes', icon: NotePencil, href: EAdminRoutes.ADDRESS_NOTES },
    ],
  },
  {
    label: 'layout.navGroup.coop',
    items: [
      { title: 'layout.nav.settings', icon: GearSix, href: EAdminRoutes.INSTANCE_CONFIGURATION },
      // Admins' and dispatchers' logins (spec 0108).
      { title: 'layout.nav.logins', icon: Key, href: EAdminRoutes.LOGINS },
      // What is erased on its own, with a mark when an erasing job has stopped (spec 0078, AC-12). High in the
      // group, so the mark is seen with less scrolling.
      { title: 'layout.nav.privacy', icon: ShieldCheck, href: EAdminRoutes.PRIVACY, badge: PrivacyBadge },
      // People's requests about their data, counted while any is due within 7 days or overdue (spec 0078, AC-13).
      { title: 'layout.nav.dataRequests', icon: ClipboardText, href: EAdminRoutes.DATA_REQUESTS, badge: DataRequestsBadge },
      // What each restaurant owes, billed by hand (spec 0036).
      { title: 'layout.nav.charges', icon: Coins, href: EAdminRoutes.CHARGES },
      // The co-op's totals only (spec 0040); one rider's time worked is on that rider's page.
      { title: 'layout.nav.timeWorked', icon: Timer, href: EAdminRoutes.TIME_WORKED },
      { title: 'layout.nav.history', icon: ClockCounterClockwise, href: EAdminRoutes.HISTORY },
    ],
  },
]

// Spec 0108 (AC-23): every page a dispatcher may open, by its route. A page not named here is for admins, also a new one.
const DISPATCHER_PATHS: readonly string[] = [
  EAdminRoutes.HOME,
  EAdminRoutes.DELIVERIES,
  EAdminRoutes.DELIVERY_DETAILS,
  EAdminRoutes.CHAT,
  EAdminRoutes.CHAT_THREAD,
  EAdminRoutes.SOS,
  EAdminRoutes.SOS_DETAILS,
  EAdminRoutes.PRODUCT_REPORTS,
  EAdminRoutes.SPLIT_REQUESTS,
  EAdminRoutes.COURIERS,
  EAdminRoutes.COURIER_DETAILS,
  EAdminRoutes.PARTNERS,
  EAdminRoutes.PARTNER_DETAILS,
  EAdminRoutes.SHIFT_SLOTS,
  EAdminRoutes.ADDRESS_NOTES,
  // Next's own pages for a wrong address: it is wrong for everyone, not "for admins".
  '/404',
  '/_error',
]

// Whole routes, never the start of one: "/couriers" is a dispatcher's and "/couriers/new" is not.
export function mayOpen(role: DashboardRole, route: string): boolean {
  return role === 'ADMIN' || DISPATCHER_PATHS.includes(route)
}

// The groups this person sees, less any left empty. None while their role is not known.
export function navGroupsFor(role: DashboardRole | null): NavGroup[] {
  if (role === null) return []
  return NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => mayOpen(role, item.href)) })).filter(
    (group) => group.items.length > 0,
  )
}

// True when `pathname` is the link's page or a page under it ("/deliveries/abc" is under
// Deliveries). Dispatch ("/") only matches itself, or every page would light it up.
export function isActivePath(pathname: string, href: string): boolean {
  const path = pathname.replace(/\/$/, '')
  const target = href.replace(/\/$/, '')
  if (path === target) return true
  if (target === '') return false
  return path.startsWith(`${target}/`)
}

// The menu link the page belongs to, or undefined on a page that is under none of this person's.
export function activeNavItem(pathname: string, role: DashboardRole | null): NavItem | undefined {
  return navGroupsFor(role).flatMap((group) => group.items).find((item) => isActivePath(pathname, item.href))
}
