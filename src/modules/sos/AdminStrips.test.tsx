// Spec 0098 (AC-14 to AC-18): the SOS strips in the real frame. SosAlerts and sosAlerts are the real ones; the server's
// answer is faked, and so are the browser's sound, notifications and size observer.
import { frame, renderFrame, resetFrame } from '../../test-utils/adminFrame'
import fs from 'fs'
import path from 'path'
import { act, screen, within } from '@testing-library/react'
import type { SosIncidentAdminDto } from '@/backend-admin-sdk'
import { unlockSound } from './sosAlerts'

const audio = { state: 'suspended' }
beforeAll(() => {
  Object.defineProperty(window, 'AudioContext', {
    configurable: true,
    value: class {
      get state() {
        return audio.state
      }
      currentTime = 0
      destination = {}
      resume = async () => {}
      createOscillator = () => ({ frequency: { setValueAtTime() {} }, connect: (n: unknown) => n, start() {}, stop() {} })
      createGain = () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} })
    },
  })
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: class {
      static permission = 'granted'
      close() {}
    },
  })
})

beforeEach(() => {
  jest.restoreAllMocks()
  resetFrame()
  audio.state = 'suspended'
  ;(window.Notification as unknown as { permission: string }).permission = 'granted'
})

const incident = (id: string, state: string, first: string): SosIncidentAdminDto =>
  ({
    id,
    state,
    courier: { id: `c-${id}`, firstName: first, lastName: 'K' },
    deliveryId: null,
    startedAt: new Date(Date.now() - 60_000).toISOString(),
    createdAt: new Date().toISOString(),
    safeAt: new Date().toISOString(),
    falseAlarmAt: null,
    closedAt: null,
    closedBy: null,
    outcome: null,
    note: null,
    pointsDeletedAt: null,
  }) as SosIncidentAdminDto

const strips = () => within(screen.getByTestId('sos-banners')).getAllByRole('link')
const hrefs = () => strips().map((link) => link.getAttribute('href'))
// The box that holds everything SosAlerts draws, and keeps it in sight.
const area = () => document.querySelector('.sticky.top-0.z-20') as HTMLElement

describe('the strips (AC-14, AC-16)', () => {
  it('stand above menu and page, outside main, in a box that stays in sight and scrolls past 40% of the screen', () => {
    frame.sos = { data: [incident('a1', 'ACTIVE', 'Nikos')] }
    renderFrame()
    const list = screen.getByTestId('sos-banners')
    expect(screen.getByRole('main')).not.toContainElement(list)
    expect(area()).toContainElement(list)
    // 40% of the screen, but never less than three strips (9rem): a phone on its side.
    expect(area()).toHaveClass('sticky', 'top-0', 'max-h-[max(40svh,9rem)]', 'overflow-y-auto')
    const wrapper = document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement
    expect(wrapper).not.toContainElement(list)
    expect(area().compareDocumentPosition(wrapper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The skip link is still the first thing Tab reaches, and shows below the strips.
    const focusable = document.querySelector('a[href], button, input, [tabindex="0"]') as HTMLElement
    expect(focusable).toHaveTextContent('Skip to content')
    expect(focusable).toHaveClass('focus:top-[calc(var(--alerts-height,0px)_+_1rem)]')
  })

  it('gives each active SOS a red strip, unknown states their own, then three awaiting close in one soft line', () => {
    frame.sos = {
      data: [
        incident('w1', 'AWAITING_CLOSE', 'A'),
        incident('x1', 'SOMETHING_NEW', 'B'),
        incident('a1', 'ACTIVE', 'C'),
        incident('w2', 'AWAITING_CLOSE', 'D'),
        incident('a2', 'ACTIVE', 'E'),
        incident('w3', 'AWAITING_CLOSE', 'F'),
      ],
    }
    renderFrame()
    expect(hrefs()).toEqual(['/sos/a1', '/sos/a2', '/sos/x1', '/sos'])
    expect(strips()[0]).toHaveClass('bg-destructive')
    expect(strips()[1]).toHaveClass('bg-destructive')
    expect(strips()[3]).toHaveClass('bg-destructive-soft')
    expect(strips()[3]).not.toHaveClass('bg-destructive')
    expect(strips()[3]).toHaveTextContent('3 SOS awaiting close')
  })

  it('shows one awaiting close as its own soft strip, after the active ones', () => {
    frame.sos = { data: [incident('w1', 'AWAITING_CLOSE', 'A'), incident('a1', 'ACTIVE', 'C')] }
    renderFrame()
    expect(hrefs()).toEqual(['/sos/a1', '/sos/w1'])
    expect(strips()[1]).toHaveClass('bg-destructive-soft')
  })

  it('has one live region, the list, additions only, and no role="alert"', () => {
    frame.sos = { data: [incident('a1', 'ACTIVE', 'A'), incident('a2', 'ACTIVE', 'B')] }
    renderFrame()
    const live = area().querySelectorAll('[aria-live]')
    expect(Array.from(live)).toEqual([screen.getByTestId('sos-banners')])
    expect(live[0]).toHaveAttribute('aria-live', 'assertive')
    expect(live[0]).toHaveAttribute('aria-relevant', 'additions')
    expect(screen.queryAllByRole('alert')).toEqual([])
  })
})

describe('the notices (AC-15, AC-16)', () => {
  it('"could not be checked" and "alerts off" come after the strips, in the same area', () => {
    frame.sos = { data: [incident('a1', 'ACTIVE', 'A')], isError: true }
    renderFrame()
    const list = screen.getByTestId('sos-banners')
    for (const id of ['sos-unreachable', 'sos-alerts-off']) {
      const notice = screen.getByTestId(id)
      expect(area()).toContainElement(notice)
      expect(list.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('says notifications are blocked, in the same area', async () => {
    window.localStorage.setItem('sosAlertsEnabled', '1')
    audio.state = 'running'
    await unlockSound()
    ;(window.Notification as unknown as { permission: string }).permission = 'denied'
    renderFrame()
    expect(area()).toContainElement(screen.getByTestId('sos-notifications-blocked'))
    expect(screen.queryByTestId('sos-alerts-off')).toBeNull()
  })

  // Whether "alerts off" was put into the page at any moment, even if it was taken away again.
  function watchForAlertsOff() {
    const observer = new MutationObserver(() => {})
    observer.observe(document.body, { childList: true, subtree: true })
    const selector = '[data-testid="sos-alerts-off"]'
    return () =>
      observer
        .takeRecords()
        // Taken out again counts too: the first draw puts the whole frame in at once, and by the time we look a
        // notice that flashed is gone from it, leaving only the record of its removal.
        .flatMap((record) => [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)])
        .some((node) => node instanceof Element && (node.matches(selector) || !!node.querySelector(selector)))
  }

  it('the watch itself sees the notice when alerts are not on', () => {
    const seen = watchForAlertsOff()
    renderFrame()
    expect(seen()).toBe(true)
  })

  it('a frame drawn with alerts already on never shows "alerts off", not for one draw', async () => {
    window.localStorage.setItem('sosAlertsEnabled', '1')
    audio.state = 'running'
    await unlockSound()
    const seen = watchForAlertsOff()
    // The first page, and the next one, which draws its own frame.
    renderFrame().unmount()
    renderFrame()
    expect(seen()).toBe(false)
  })
})

describe('the height the strips take (AC-16, AC-17, AC-18)', () => {
  const realObserver = window.ResizeObserver
  let watched: Map<Element, () => void>

  beforeEach(() => {
    watched = new Map()
    window.ResizeObserver = class {
      constructor(private callback: () => void) {}
      observe(target: Element) {
        watched.set(target, () => this.callback())
      }
      unobserve() {}
      disconnect() {
        watched.forEach((_, target) => watched.delete(target))
      }
    } as unknown as typeof ResizeObserver
  })
  afterEach(() => {
    window.ResizeObserver = realObserver
  })

  const variable = () => document.documentElement.style.getPropertyValue('--alerts-height')
  const resizeTo = (height: number) => {
    // offsetHeight is the rounded figure, as in a browser.
    Object.defineProperty(area(), 'offsetHeight', { configurable: true, value: Math.round(height) })
    jest.spyOn(area(), 'getBoundingClientRect').mockReturnValue({ height } as DOMRect)
    act(() => watched.get(area())?.())
  }

  it('follows the area into --alerts-height, down to 0 with the last strip', () => {
    renderFrame()
    expect(watched.has(area())).toBe(true)
    resizeTo(96)
    expect(variable()).toBe('96px')
    resizeTo(144)
    expect(variable()).toBe('144px')
    resizeTo(0)
    expect(variable()).toBe('0px')
  })

  it('is written as it is, not rounded to whole pixels', () => {
    renderFrame()
    resizeTo(96.5)
    expect(variable()).toBe('96.5px')
  })

  it('is not reset when the frame leaves the page, so nothing jumps on the next one', () => {
    const view = renderFrame()
    resizeTo(48)
    view.unmount()
    expect(variable()).toBe('48px')
    renderFrame()
    expect(variable()).toBe('48px')
  })

  it('is what the menu, the phone bar, the frame and a jump inside a page subtract', () => {
    renderFrame()
    const menu = document.querySelector('div[data-slot="sidebar"]') as HTMLElement
    expect(menu).toHaveClass('top-[var(--alerts-height,0px)]', 'h-[calc(100svh_-_var(--alerts-height,0px))]')
    expect(menu).not.toHaveClass('h-svh', 'top-0')
    const bar = screen.getByRole('button', { name: 'Open menu' }).parentElement as HTMLElement
    expect(bar).toHaveClass('sticky', 'top-[var(--alerts-height,0px)]')
    expect(document.querySelector('[data-slot="sidebar-wrapper"]')).toHaveClass('min-h-[calc(100svh_-_var(--alerts-height,0px))]')
    const css = fs.readFileSync(path.resolve(__dirname, '../../admin-web-components/styles/globals.css'), 'utf8')
    expect(css).toMatch(/scroll-padding-top:\s*calc\(var\(--alerts-height, 0px\) \+ 3\.5rem\)/)
  })

  it('the phone bar sticks below the strips on a page that scrolls, and not a second time on Messages', () => {
    const bar = () => screen.getByRole('button', { name: 'Open menu' }).parentElement as HTMLElement
    const scrolling = renderFrame()
    expect(bar()).toHaveClass('sticky', 'top-[var(--alerts-height,0px)]')
    scrolling.unmount()
    // A page of one screen's height: its box already starts below the strips.
    renderFrame(undefined, { fillViewport: true })
    expect(bar()).not.toHaveClass('sticky')
    expect(bar()).not.toHaveClass('top-[var(--alerts-height,0px)]')
  })

  it("gives the page 24 px above, 48 px below, and 16 px at the sides, 32 px from 1024 px (AC-18)", () => {
    renderFrame(<p>body</p>)
    expect(screen.getByText('body').parentElement).toHaveClass('pt-6', 'pb-12', 'px-4', 'lg:px-8')
  })
})
