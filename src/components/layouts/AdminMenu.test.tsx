// Spec 0098 (AC-1 to AC-6, AC-8, AC-12, AC-13, AC-18, AC-19): the menu, its foot and the phone's bar, through the real frame.
import { frame, renderFrame, resetFrame } from '../../test-utils/adminFrame'
import fs from 'fs'
import path from 'path'
import { act, fireEvent, screen, within } from '@testing-library/react'
import {
  ArrowsSplit,
  CalendarBlank,
  ChatCircle,
  ClipboardText,
  ClockCounterClockwise,
  Coins,
  GearSix,
  Key,
  MapPin,
  Megaphone,
  Moped,
  NotePencil,
  Package,
  Scales,
  ShieldCheck,
  Siren,
  Storefront,
  Timer,
  WarningCircle,
} from '@phosphor-icons/react'
import { activeNavItem, NAV_GROUPS } from './navGroups'
import { el } from '../../i18n/resources/el'
import { en } from '../../i18n/resources/en'

beforeEach(() => {
  jest.restoreAllMocks()
  resetFrame()
})

const MENU: [string, [string, string, unknown][]][] = [
  [
    'Run the day',
    [
      ['Dispatch', '/', MapPin],
      ['Deliveries', '/deliveries', Package],
      ['Messages', '/chat', ChatCircle],
      ['SOS', '/sos', Siren],
      ['Product reports', '/product-reports', WarningCircle],
      ['Split requests', '/split-requests', ArrowsSplit],
    ],
  ],
  [
    'People',
    [
      ['Couriers', '/couriers', Moped],
      ['Restaurants', '/partners', Storefront],
      ['Shift slots', '/shift-slots', CalendarBlank],
      ['Complaints', '/complaints', Megaphone],
      ['Reviews', '/reviews', Scales],
      ['Address notes', '/address-notes', NotePencil],
    ],
  ],
  [
    'Co-op',
    [
      ['Settings', '/instance-configuration', GearSix],
      ['Logins', '/logins', Key],
      ['Privacy', '/privacy', ShieldCheck],
      ['Data requests', '/data-requests', ClipboardText],
      ['Charges', '/charges', Coins],
      ['Time worked', '/time-worked', Timer],
      ['History', '/history', ClockCounterClockwise],
    ],
  ],
]
const ALL = MENU.flatMap(([, items]) => items)

const menu = () => screen.getByRole('navigation', { name: /Main|Κύριο μενού/ })
const menuLinks = () => within(menu()).getAllByRole('link')
const openPalette = () => fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
const palette = () => document.querySelector<HTMLElement>('[data-go-to-page]') as HTMLElement
// The phone's bar: the box that holds the menu button.
const bar = () => screen.getByRole('button', { name: /Open menu|Άνοιγμα/, hidden: true }).parentElement as HTMLElement

// 19 since the Logins page (spec 0108).
describe('the 19 links (AC-1, AC-8)', () => {
  it('stand in three groups, in this order, with their addresses and icons', () => {
    renderFrame()
    expect(ALL).toHaveLength(19)
    for (const [group, items] of MENU) {
      const links = within(screen.getByRole('list', { name: group })).getAllByRole('link')
      expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(items.map(([n, h]) => [n, h]))
    }
    expect(menuLinks().map((link) => link.getAttribute('href'))).toEqual(ALL.map(([, href]) => href))
    expect(NAV_GROUPS.flatMap((g) => g.items.map((item) => item.icon))).toEqual(ALL.map(([, , icon]) => icon))
  })

  it('"Go to page" lists the same pages, groups and icons as the menu, without badges', () => {
    frame.chat = { data: { count: 7 } }
    frame.splits = { data: { open: 2 } }
    renderFrame()
    const inMenu = menuLinks().map((link) => ({
      name: link.querySelector('span')?.textContent,
      icon: link.querySelector('svg')?.innerHTML,
    }))
    openPalette()
    const options = within(palette()).getAllByRole('option')
    expect(options.map((o) => ({ name: o.textContent, icon: o.querySelector('svg')?.innerHTML }))).toEqual(inMenu)
    expect(within(palette()).queryByRole('img')).toBeNull()
    for (const [group, items] of MENU) {
      expect(within(within(palette()).getByRole('group', { name: group })).getAllByRole('option')).toHaveLength(items.length)
    }
  })

  it.each(ALL)('the phone bar names %s on %s', (name, href) => {
    frame.pathname = href
    renderFrame()
    expect(bar()).toHaveTextContent(new RegExp(`^${name}$`))
  })

  it('a page under a link lights that link and the bar names it (AC-4, AC-12)', () => {
    frame.pathname = '/privacy/notices/riders'
    renderFrame()
    expect(bar()).toHaveTextContent(/^Privacy$/)
    const current = menuLinks().filter((link) => link.hasAttribute('aria-current'))
    expect(current.map((link) => link.getAttribute('href'))).toEqual(['/privacy'])
    expect(current[0]).toHaveClass('data-[active=true]:bg-sidebar-accent', 'data-[active=true]:font-medium')
    expect(current[0]).toHaveAttribute('data-active', 'true')
  })

  it("the bar says the co-op's name on a page under no link, with 48 px buttons", () => {
    frame.pathname = '/nowhere'
    renderFrame()
    expect(bar()).toHaveTextContent(/^Volos Couriers$/)
    expect(menuLinks().filter((link) => link.hasAttribute('aria-current'))).toEqual([])
    const [menuButton, search] = within(bar()).getAllByRole('button')
    expect(menuButton).toHaveClass('size-12')
    expect(search).toHaveAccessibleName('Go to page')
    expect(bar()).toHaveClass('lg:hidden', 'sticky')
  })

  it('every page file that draws the frame is in the list or under one of its links', () => {
    const src = path.resolve(__dirname, '../..')
    const files = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? files(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
      )
    // A page draws the frame itself, or through a module it imports (chat does).
    const drawsFrame = (file: string): boolean => {
      const text = fs.readFileSync(file, 'utf8')
      if (text.includes('<DefaultLayout')) return true
      return Array.from(text.matchAll(/from '@\/(modules\/[^']+)'/g)).some(([, module]) => {
        const found = ['.tsx', '.ts', '/index.ts', '/index.tsx'].map((end) => path.join(src, module + end)).find(fs.existsSync)
        return !!found && fs.readFileSync(found, 'utf8').includes('<DefaultLayout')
      })
    }
    const routes = files(path.join(src, 'pages'))
      // _app is no route: it wraps every page in RoleGuard, which draws the frame for a refusal (spec 0108).
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|_app\./.test(file) && drawsFrame(file))
      .map((file) => {
        const route = path.relative(path.join(src, 'pages'), file).replace(/\.tsx?$/, '')
        return '/' + route.replace(/(^|\/)(index|\[\[\.\.\.[^\]]+\]\])$/, '')
      })
    expect(routes).toEqual(expect.arrayContaining(['/', '/chat', '/privacy/notices/[audience]']))
    expect(routes.filter((route) => !activeNavItem(route, 'ADMIN'))).toEqual([])
    // And the other way: each link has its page.
    expect(ALL.map(([, href]) => href).filter((href) => !routes.includes(href))).toEqual([])
  })

  it('has every word in both languages (AC-19)', () => {
    expect([en.layout.goToPage.title, el.layout.goToPage.title]).toEqual(['Go to page', 'Μετάβαση σε σελίδα'])
    expect([en.layout.goToPage.none, el.layout.goToPage.none]).toEqual(['No page matches', 'Καμία σελίδα δεν ταιριάζει'])
    expect([en.layout.signOut, el.layout.signOut]).toEqual(['Sign out', 'Αποσύνδεση'])
    renderFrame(undefined, { language: 'el' })
    expect(screen.getByRole('button', { name: 'Αποσύνδεση' })).toBeInTheDocument()
    expect(menuLinks().map((link) => link.textContent)).toEqual(
      NAV_GROUPS.flatMap((g) => g.items.map((item) => el.layout.nav[item.title.split('.').pop() as keyof typeof el.layout.nav])),
    )
  })
})

describe('head and foot (AC-2, AC-3)', () => {
  it("has the sign, the co-op's name and Go to page at the head; name, password, language and Sign out at the foot", () => {
    renderFrame()
    const header = document.querySelector('[data-slot="sidebar-header"]') as HTMLElement
    const footer = document.querySelector('[data-slot="sidebar-footer"]') as HTMLElement
    expect(within(header).getByAltText('OpenCourier')).toHaveAttribute('height', '48')
    expect(header).toHaveTextContent('Volos Couriers')
    expect(header).not.toHaveTextContent('Διαχείριση')
    expect(within(header).getByRole('button', { name: 'Go to page' })).toHaveClass('hidden', 'lg:flex')
    const nameButton = within(footer).getByRole('button', { name: 'Your name in records: Eleni' })
    const password = within(footer).getByRole('button', { name: 'Change password' })
    const languages = within(footer).getByRole('group')
    // Spec 0108 (AC-18): under the name, above the language line.
    const before = (a: Element, b: Element) => expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    before(nameButton, password)
    before(password, languages)
    const signOut = within(footer).getByRole('button', { name: 'Sign out' })
    // Sign out shares the language switch's line.
    expect(signOut.parentElement).toBe(languages.parentElement)
    expect(signOut.parentElement).not.toContainElement(nameButton)
    // Only the links scroll: head and foot are outside the scrolling box.
    const content = document.querySelector('[data-slot="sidebar-content"]') as HTMLElement
    expect(content).toHaveClass('overflow-auto', 'flex-1', 'min-h-0')
    expect(content).toContainElement(menu())
    expect(content).not.toContainElement(header)
    expect(content).not.toContainElement(footer)
  })

  // Spec 0108: `cn` kept `h-svh` beside the height the menu asks for, and it won, so Sign out fell below the screen.
  it("is as tall as what the SOS strips leave, with no other height beside it", () => {
    renderFrame()
    const panel = document.querySelector('[data-slot="sidebar"]') as HTMLElement
    const heights = panel.className.split(' ').filter((name) => /^h-/.test(name))
    expect(heights).toEqual(['h-[calc(100svh_-_var(--alerts-height,0px))]'])
  })

  it('keeps the place of the name button while the name loads', () => {
    const place = () => document.querySelector('[data-slot="sidebar-footer"]')?.firstElementChild as HTMLElement
    frame.me = { data: undefined }
    const view = renderFrame()
    expect(place()).toHaveClass('min-h-12', 'lg:min-h-8')
    expect(place()).toBeEmptyDOMElement()
    frame.me = { data: { email: 'admin@example.test', displayName: '' } }
    view.again()
    expect(place()).toHaveClass('min-h-12', 'lg:min-h-8')
    expect(within(place()).getByRole('button')).toHaveClass('h-12', 'lg:h-8')
  })
})

describe("the phone's menu (AC-13)", () => {
  it('closes when the page already open is picked, where no change of page would close it', () => {
    frame.pathname = '/reviews'
    renderFrame()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Reviews' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Beside the page (from 1024 px) head and foot never move (AC-3), however low the screen.
  it('lets the whole panel scroll on a low screen under 1024 px only', () => {
    renderFrame()
    const classes = (document.querySelector('[data-slot="sidebar-content"]') as HTMLElement).className.split(' ')
    const lowScreen = classes.filter((name) => name.includes('max-height:500px'))
    expect(lowScreen).toEqual([
      'max-lg:[@media(max-height:500px)]:flex-none',
      'max-lg:[@media(max-height:500px)]:overflow-visible',
    ])
  })

  it('holds the same head, links and foot with 48 px rows, scrolls as a whole, and closes after a choice', () => {
    const view = renderFrame()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    const sheet = screen.getByRole('dialog')
    expect(sheet).toHaveClass('overflow-y-auto')
    expect(sheet).toHaveTextContent('Volos Couriers')
    const links = within(sheet).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(ALL.map(([, href]) => href))
    links.forEach((link) => expect(link).toHaveClass('h-12'))
    expect(within(sheet).getByRole('button', { name: 'Sign out' })).toHaveClass('h-12')
    // The bar has Go to page: the sheet (only ever seen below 1024 px) hides its own button there.
    const own = sheet.querySelector('[aria-keyshortcuts]') as HTMLElement
    expect(own).toHaveClass('hidden', 'lg:flex')
    frame.pathname = '/reviews'
    view.again()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('badges (AC-5)', () => {
  type Case = [string, () => void, RegExp, string, string, string]
  const failed = { data: undefined, isError: true }
  const cases: Case[] = [
    ['unread messages', () => (frame.chat = { data: { count: 5 } }), /^Messages/, '5', '5 unread', 'bg-primary'],
    ['split requests waiting', () => (frame.splits = { data: { open: 2 } }), /^Split requests/, '2!', '2 waiting for an answer', 'bg-primary'],
    ['split requests not counted', () => (frame.splits = failed), /^Split requests/, '?', 'Open split requests could not be counted', 'bg-secondary'],
    ['reviews open', () => (frame.reviews = { data: { open: 3, overdue: 0 } }), /^Reviews/, '3', '3 open', 'bg-primary'],
    ['reviews overdue', () => (frame.reviews = { data: { open: 4, overdue: 1 } }), /^Reviews/, '4!', '4 open, 1 overdue', 'bg-primary'],
    ['reviews not counted', () => (frame.reviews = failed), /^Reviews/, '?', 'Open review requests could not be counted', 'bg-secondary'],
    ['erasing stopped', () => (frame.retention = { data: { jobs: [], warning: true, deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null } } }), /^Privacy/, '!', 'An erasing job has not succeeded for 48 hours', 'bg-warning'],
    ['erasing not checked', () => (frame.retention = failed), /^Privacy/, '?', 'The erasing jobs could not be checked', 'bg-secondary'],
    ['data requests due', () => (frame.dataRequests = { data: { dueSoon: 2, overdue: 0 } }), /^Data requests/, '2', '2 requests due within 7 days', 'bg-primary'],
    ['data requests overdue', () => (frame.dataRequests = { data: { dueSoon: 0, overdue: 1 } }), /^Data requests/, '1!', '1 request overdue', 'bg-primary'],
    ['data requests stale', () => (frame.dataRequests = { data: { dueSoon: 1, overdue: 1 }, isError: true }), /^Data requests/, '2!?', 'Could not be counted again. The last count was 2.', 'bg-primary'],
    ['data requests not counted', () => (frame.dataRequests = failed), /^Data requests/, '?', '', 'bg-secondary'],
  ]

  it.each(cases)('%s: inside its link, with its words, never red', (_, set, linkName, text, words, tone) => {
    set()
    renderFrame()
    const link = within(menu()).getByRole('link', { name: linkName })
    const badge = within(link).getByRole('img')
    expect(badge.textContent).toBe(text)
    if (words) expect(badge).toHaveAccessibleName(words)
    expect(badge.getAttribute('aria-label')).toBeTruthy()
    // So the link's own name says it.
    expect(link.getAttribute('aria-label')).toBeNull()
    expect(link).toHaveAccessibleName(expect.stringContaining(String(badge.getAttribute('aria-label'))))
    expect(badge).toHaveClass(tone, 'rounded-full')
    expect(badge.className).not.toMatch(/destructive|red/)
    expect(within(menu()).getAllByRole('img')).toHaveLength(1)
  })

  it('there are no badges with nothing waiting', () => {
    renderFrame()
    expect(within(menu()).queryByRole('img')).toBeNull()
  })
})

describe("the page's own link is brought into the menu's view (AC-3)", () => {
  const resized: (() => void)[] = []
  let box: { slot: string; overflows: boolean; linkTop: number }
  let scrolled: Map<Element, number>
  const realObserver = window.ResizeObserver
  const realRect = Element.prototype.getBoundingClientRect

  beforeEach(() => {
    resized.length = 0
    scrolled = new Map()
    box = { slot: 'sidebar-content', overflows: true, linkTop: 500 }
    window.ResizeObserver = class {
      constructor(private callback: () => void) {}
      observe(target: Element) {
        if ((target as HTMLElement).dataset.slot === 'sidebar') resized.push(() => this.callback())
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    const slot = (node: Element) => (node as HTMLElement).dataset.slot
    Object.defineProperties(Element.prototype, {
      clientHeight: { configurable: true, get: () => 300 },
      scrollHeight: {
        configurable: true,
        get(this: Element) {
          return box.overflows && slot(this) === box.slot ? 900 : 300
        },
      },
      scrollTop: {
        configurable: true,
        get(this: Element) {
          return scrolled.get(this) ?? 0
        },
        set(this: Element, value: number) {
          scrolled.set(this, value)
        },
      },
    })
    // The scrolling box shows 100 to 400; a link is 32 px high.
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const top = this.tagName === 'A' ? box.linkTop : 100
      return { top, bottom: top + (this.tagName === 'A' ? 32 : 300) } as DOMRect
    }
  })

  afterEach(() => {
    window.ResizeObserver = realObserver
    Element.prototype.getBoundingClientRect = realRect
    for (const name of ['clientHeight', 'scrollHeight', 'scrollTop']) delete (Element.prototype as never)[name]
  })

  const moved = () => Array.from(scrolled, ([node, top]) => [(node as HTMLElement).dataset.slot ?? node.tagName, top])

  it('scrolls just enough down at the first draw, and again when the menu is resized; never the window', () => {
    const windowScroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const intoView = jest.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {})
    frame.pathname = '/time-worked'
    renderFrame()
    // 532 - 400
    expect(moved()).toEqual([['sidebar-content', 132]])
    box.linkTop = 420
    act(() => resized.forEach((call) => call()))
    expect(moved()).toEqual([['sidebar-content', 132 + 52]])
    expect(windowScroll).not.toHaveBeenCalled()
    expect(intoView).not.toHaveBeenCalled()
  })

  it('scrolls up to a link above the view', () => {
    box.linkTop = 40
    renderFrame()
    expect(moved()).toEqual([['sidebar-content', -60]])
  })

  it('scrolls the whole panel when that is what scrolls (a phone on its side)', () => {
    box.slot = 'sidebar'
    frame.pathname = '/time-worked'
    renderFrame()
    expect(moved()).toEqual([['sidebar', 132]])
  })

  it('leaves everything where it is when the menu fits, or the link is in view', () => {
    box.overflows = false
    const first = renderFrame()
    expect(moved()).toEqual([])
    first.unmount()
    box = { slot: 'sidebar-content', overflows: true, linkTop: 200 }
    renderFrame()
    expect(moved().every(([, top]) => top === 0)).toBe(true)
  })
})
