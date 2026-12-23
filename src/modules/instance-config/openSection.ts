import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { FIRST_SECTION, sectionInHash, type SectionId } from './settingSections'
import type { SettingKey } from './settingsDiff'

// Which section the address names (spec 0102, AC-1): null when it names none, and then a wide window shows the first
// section and a phone the menu.
export function useOpenSection(): SectionId | null {
  const router = useRouter()
  // Read at once, not in an effect: the page draws only in the browser, so the right section is there from the first paint.
  const [open, setOpen] = useState<SectionId | null>(() =>
    typeof window === 'undefined' ? null : sectionInHash(window.location.hash) ?? null,
  )
  useEffect(() => {
    const read = () => {
      const { hash } = window.location
      const named = sectionInHash(hash)
      // A name that is no section leaves the page as it is: "Skip to content" writes #main there.
      if (named || hash === '' || hash === '#') setOpen(named ?? null)
    }
    // Plain links and Back tell the browser; a link of the menu on the left (the router's) tells only the router.
    window.addEventListener('hashchange', read)
    router.events.on('hashChangeComplete', read)
    router.events.on('routeChangeComplete', read)
    return () => {
      window.removeEventListener('hashchange', read)
      router.events.off('hashChangeComplete', read)
      router.events.off('routeChangeComplete', read)
    }
  }, [router])
  return open
}

// The open section, handed down to every section. Outside the page (a section drawn alone) there is none, and it shows.
export const OpenSectionContext = createContext<{ open: SectionId | null } | null>(null)

export function useSection(id: SectionId): { isOpen: boolean; className: string | undefined } {
  const context = useContext(OpenSectionContext)
  if (!context || context.open === id) return { isOpen: true, className: undefined }
  return {
    isOpen: false,
    // With no section in the address the first one shows beside the menu, and on a phone the menu stands alone.
    className: context.open === null && id === FIRST_SECTION ? 'max-lg:hidden' : 'hidden',
  }
}

export const sectionTitleId = (id: SectionId) => `${id}-title`
export const menuLinkId = (id: SectionId) => `menu-${id}`

// Takes the focus and says whether it did: an element that is not shown refuses it.
function focusOn(id: string): boolean {
  const element = document.getElementById(id)
  element?.focus({ preventScroll: true })
  return element !== null && document.activeElement === element
}

// The keyboard's place after the section changed: its heading, or with none open the first section's, or on a phone the
// menu's link of the section you came from.
export function focusSection(open: SectionId | null, from: SectionId | null = null): void {
  if (!focusOn(sectionTitleId(open ?? FIRST_SECTION))) focusOn(menuLinkId(from ?? FIRST_SECTION))
}

// The keyboard's place on one setting's own control (AC-7), in the middle of what the save bar leaves free.
export function focusSetting(key: SettingKey, section: SectionId): void {
  const inSection = (selector: string) => document.querySelector<HTMLElement>(`[data-section="${section}"] ${selector}`)
  const control =
    key === 'courierMatcherType'
      ? inSection('[role=radio][aria-checked=true]') ?? inSection('[role=radio]')
      : key === 'name'
      ? document.getElementById('instanceName')
      : document.getElementById(key) ??
        // A preset list: its first box, or Add when it has none.
        document.getElementById(`${key}-0-el`) ??
        document.getElementById(`${key}-add`)
  if (!control) return focusSection(section)
  control.focus({ preventScroll: true })
  control.scrollIntoView({ block: 'center' })
}

// Which section the menu marks, and why (AC-6).
export type SectionMark = 'changed' | 'blocked'

// A menu link's click handler and the bar's: `goTo(key)` opens the setting's section and lands on its control.
export function useSectionFocus(open: SectionId | null, sectionFor: (key: SettingKey) => SectionId) {
  const [target, setTarget] = useState<{ key: SettingKey } | null>(null)
  const [previous, setPrevious] = useState(open)
  useEffect(() => {
    if (target) {
      // Not open yet: this runs again when it is.
      if (open !== sectionFor(target.key)) return
      setTarget(null)
      setPrevious(open)
      focusSetting(target.key, sectionFor(target.key))
      return
    }
    if (open === previous) return
    setPrevious(open)
    window.scrollTo(0, 0)
    focusSection(open, previous)
  }, [open, previous, target, sectionFor])
  return useCallback((key: SettingKey) => setTarget({ key }), [])
}
