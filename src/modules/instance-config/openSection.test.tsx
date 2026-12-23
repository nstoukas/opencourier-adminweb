import React from 'react'
import { act, renderHook } from '@testing-library/react'
import {
  OpenSectionContext,
  focusSection,
  focusSetting,
  useOpenSection,
  useSection,
  useSectionFocus,
} from './openSection'
import { sectionOf, type SectionId } from './settingSections'
import type { SettingKey } from './settingsDiff'

// The router's event emitter, so a test can fire what a link of the left menu would.
const mockHandlers = new Map<string, Set<() => void>>()
const mockRouter = {
  events: {
    on: (name: string, handler: () => void) => {
      mockHandlers.set(name, (mockHandlers.get(name) ?? new Set()).add(handler))
    },
    off: (name: string, handler: () => void) => {
      mockHandlers.get(name)?.delete(handler)
    },
  },
}
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))

const setHash = (hash: string) => window.history.replaceState(null, '', `/instance-configuration${hash}`)
const hashChange = (hash: string) =>
  act(() => {
    setHash(hash)
    window.dispatchEvent(new Event('hashchange'))
  })
const routerEvent = (name: string, hash: string) =>
  act(() => {
    setHash(hash)
    mockHandlers.get(name)?.forEach((handler) => handler())
  })

beforeEach(() => {
  setHash('')
  mockHandlers.clear()
  document.body.innerHTML = ''
})

describe('useOpenSection (spec 0102, AC-1, AC-3)', () => {
  it('AC-3: reads the address before the first paint', () => {
    setHash('#privacy')
    const seen: (SectionId | null)[] = []
    renderHook(() => {
      seen.push(useOpenSection())
    })
    expect(seen[0]).toBe('privacy')
  })

  it('AC-1: at load an unknown name counts as none', () => {
    setHash('#nothing')
    const { result } = renderHook(() => useOpenSection())
    expect(result.current).toBeNull()
  })

  it('AC-1: follows Back, Forward and plain links through hashchange', () => {
    const { result } = renderHook(() => useOpenSection())
    hashChange('#box')
    expect(result.current).toBe('box')
    hashChange('#privacy')
    expect(result.current).toBe('privacy')
    hashChange('')
    expect(result.current).toBeNull()
  })

  it('AC-1: a later unknown name changes nothing, a bare # goes to the menu', () => {
    const { result } = renderHook(() => useOpenSection())
    hashChange('#box')
    hashChange('#main')
    expect(result.current).toBe('box')
    hashChange('#')
    expect(result.current).toBeNull()
  })

  it.each(['hashChangeComplete', 'routeChangeComplete'])('AC-1: follows the router event %s', (name) => {
    const { result } = renderHook(() => useOpenSection())
    routerEvent(name, '#shifts')
    expect(result.current).toBe('shifts')
  })

  it('AC-1: stops listening when the page goes away', () => {
    const removed = jest.spyOn(window, 'removeEventListener')
    const { unmount } = renderHook(() => useOpenSection())
    unmount()
    expect(removed).toHaveBeenCalledWith('hashchange', expect.any(Function))
    expect(Array.from(mockHandlers.values()).map((set) => set.size)).toEqual([0, 0])
    removed.mockRestore()
  })
})

describe('useSection (spec 0102, AC-1, AC-2, AC-3, AC-5)', () => {
  const section = (id: SectionId, open: SectionId | null) =>
    renderHook(() => useSection(id), {
      wrapper: ({ children }) => (
        <OpenSectionContext.Provider value={{ open }}>{children}</OpenSectionContext.Provider>
      ),
    }).result.current

  it('a section drawn on its own shows', () => {
    expect(renderHook(() => useSection('box')).result.current).toEqual({ isOpen: true, className: undefined })
  })

  it('AC-1: the open one shows and every other is hidden', () => {
    expect(section('box', 'box')).toEqual({ isOpen: true, className: undefined })
    expect(section('pricing', 'box')).toEqual({ isOpen: false, className: 'hidden' })
    expect(section('fairness', 'box')).toEqual({ isOpen: false, className: 'hidden' })
  })

  it('AC-2, AC-3: with no name Pricing shows on a wide window only and the rest nowhere', () => {
    expect(section('pricing', null)).toEqual({ isOpen: false, className: 'max-lg:hidden' })
    expect(section('box', null)).toEqual({ isOpen: false, className: 'hidden' })
  })
})

// A heading, a menu link and some controls, as the page draws them.
function draw(html: string) {
  document.body.innerHTML = html
}
const focusedId = () => (document.activeElement as HTMLElement).id

describe('focusSection (spec 0102, AC-4, AC-12)', () => {
  it('goes to the heading of the section', () => {
    draw('<h2 id="box-title" tabindex="-1">Box</h2><a id="menu-box" href="#box">Box</a>')
    focusSection('box')
    expect(focusedId()).toBe('box-title')
  })

  it('with none open goes to the first section heading', () => {
    draw('<h2 id="pricing-title" tabindex="-1">Pricing</h2>')
    focusSection(null)
    expect(focusedId()).toBe('pricing-title')
  })

  it('on a phone with the menu alone goes to the link of the section you came from', () => {
    draw('<a id="menu-pricing" href="#pricing">Pricing</a><a id="menu-box" href="#box">Box</a>')
    focusSection(null, 'box')
    expect(focusedId()).toBe('menu-box')
  })

  it('with nowhere to come from goes to the first link', () => {
    draw('<a id="menu-pricing" href="#pricing">Pricing</a>')
    focusSection(null)
    expect(focusedId()).toBe('menu-pricing')
  })
})

describe('focusSetting (spec 0102, AC-7)', () => {
  const inSection = (key: SettingKey, inner: string) =>
    draw(
      `<section data-section="${sectionOf[key]}"><h2 id="${sectionOf[key]}-title" tabindex="-1">T</h2>${inner}</section>`,
    )

  it('goes to the box of the setting and brings it to the middle, clear of the bar', () => {
    inSection('quoteBaseFee', '<input id="quoteBaseFee" />')
    const scroll = jest.fn()
    ;(document.getElementById('quoteBaseFee') as HTMLElement).scrollIntoView = scroll
    focusSetting('quoteBaseFee', 'pricing')
    expect(focusedId()).toBe('quoteBaseFee')
    expect(scroll).toHaveBeenCalledWith({ block: 'center' })
  })

  it('for the matcher goes to the chosen option', () => {
    inSection(
      'courierMatcherType',
      '<button id="a" role="radio" aria-checked="false">A</button><button id="b" role="radio" aria-checked="true">B</button>',
    )
    focusSetting('courierMatcherType', 'matching')
    expect(focusedId()).toBe('b')
  })

  it('for the matcher with nothing chosen goes to the first option', () => {
    inSection('courierMatcherType', '<button id="a" role="radio" aria-checked="false">A</button>')
    focusSetting('courierMatcherType', 'matching')
    expect(focusedId()).toBe('a')
  })

  it('for the name goes to the instance name box', () => {
    inSection('name', '<input id="instanceName" />')
    focusSetting('name', 'instance')
    expect(focusedId()).toBe('instanceName')
  })

  it('for a preset list goes to its first box, else to Add', () => {
    inSection(
      'chatQuickRepliesCourier',
      '<input id="chatQuickRepliesCourier-0-el" /><button id="chatQuickRepliesCourier-add">Add</button>',
    )
    focusSetting('chatQuickRepliesCourier', 'instance')
    expect(focusedId()).toBe('chatQuickRepliesCourier-0-el')

    inSection('chatQuickRepliesCourier', '<button id="chatQuickRepliesCourier-add">Add</button>')
    focusSetting('chatQuickRepliesCourier', 'instance')
    expect(focusedId()).toBe('chatQuickRepliesCourier-add')
  })

  it('for the service area, which has no box, goes to the heading', () => {
    inSection('region', '<div>map</div>')
    focusSetting('region', 'service-area')
    expect(focusedId()).toBe('service-area-title')
  })
})

describe('useSectionFocus (spec 0102, AC-4, AC-7)', () => {
  const sectionFor = (key: SettingKey) => sectionOf[key]
  let scrollTo: jest.SpyInstance

  beforeEach(() => {
    scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {})
    draw(`
      <a id="menu-pricing" href="#pricing">Pricing</a><a id="menu-box" href="#box">Box</a>
      <h2 id="pricing-title" tabindex="-1">Pricing</h2>
      <section data-section="pricing"><input id="quoteBaseFee" /></section>
      <h2 id="box-title" tabindex="-1">Box</h2>
      <section data-section="box"><input id="boxUnitsSmall" /></section>
    `)
  })
  afterEach(() => scrollTo.mockRestore())

  const start = (open: SectionId | null) =>
    renderHook(({ section }) => useSectionFocus(section, sectionFor), { initialProps: { section: open } })

  it('AC-4: loading the page moves nothing', () => {
    start('box')
    expect(document.activeElement).toBe(document.body)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('AC-4: opening a section moves to its heading and the page to its top', () => {
    const { rerender } = start(null)
    rerender({ section: 'box' })
    expect(focusedId()).toBe('box-title')
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it('AC-7: a link of the bar to the section already open lands on the control', () => {
    const { result } = start('box')
    act(() => result.current('boxUnitsSmall'))
    expect(focusedId()).toBe('boxUnitsSmall')
  })

  it('AC-7: a link of the bar to another section waits for it and lands on the control, not the heading', () => {
    const { result, rerender } = start('pricing')
    act(() => result.current('boxUnitsSmall'))
    expect(document.activeElement).toBe(document.body)
    rerender({ section: 'box' })
    expect(focusedId()).toBe('boxUnitsSmall')
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('AC-7: after it has landed, the next change of section goes to the heading again', () => {
    const { result, rerender } = start('pricing')
    act(() => result.current('boxUnitsSmall'))
    rerender({ section: 'box' })
    rerender({ section: 'pricing' })
    expect(focusedId()).toBe('pricing-title')
  })

  it('AC-7: the same link pressed twice lands on the control both times', () => {
    const { result } = start('box')
    act(() => result.current('boxUnitsSmall'))
    ;(document.activeElement as HTMLElement).blur()
    act(() => result.current('boxUnitsSmall'))
    expect(focusedId()).toBe('boxUnitsSmall')
  })

  it('AC-4: back to the phone menu lands on the link of the section left', () => {
    const { rerender } = start('box')
    ;(document.getElementById('pricing-title') as HTMLElement).remove()
    rerender({ section: null })
    expect(focusedId()).toBe('menu-box')
  })
})
