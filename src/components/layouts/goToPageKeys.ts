import { useEffect, useRef } from 'react'

// The keys of "Go to page". Apart from the list itself (GoToPage.tsx), because these must work at once and the list's code
// comes after the page (row 444). So nothing here may import that file.

// Something that already holds the keyboard: a dialog, the phone's menu, an open list or menu.
const OPEN_LAYER = ['dialog', 'alertdialog', 'menu', 'listbox'].map((role) => `[role="${role}"][data-state="open"]`).join(',')

export function isMac(): boolean {
  return /mac|iphone|ipad/i.test(navigator.platform)
}

/** Opens "Go to page" with Ctrl K, or ⌘K on a Mac (spec 0098, AC-7). */
export function useGoToPageKeys(open: () => void) {
  // A ref keeps the newest function without adding the listener again on each render.
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const withModifier = isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      // With the Greek keyboard on, the same key writes "κ".
      if (!withModifier || event.altKey || event.shiftKey || !['k', 'κ'].includes(event.key.toLowerCase())) return
      // Inside the open list the keys do nothing, and the browser's own search bar must not take the focus either.
      if (document.querySelector('[data-go-to-page]')) return event.preventDefault()
      if (document.querySelector(OPEN_LAYER)) return
      event.preventDefault()
      openRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
