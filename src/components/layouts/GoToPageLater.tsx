import dynamic, { type DynamicOptionsLoadingProps } from 'next/dynamic'
import { createContext, useContext, useEffect } from 'react'
// `import type` brings in only the type, which is gone once the app is built, so the list's code does not come along.
import type { GoToPageProps } from './GoToPage'

// The list with its search box is code of its own, fetched right after the page is drawn: no page waits for it (row 444).
// `ssr: false`: drawn in the browser only.
const GoToPage = dynamic(() => import('./GoToPage').then((file) => file.GoToPage), { ssr: false, loading: NotHereYet })

// Next gives NotHereYet only the state of the download. Through this context it also learns whether someone asked for the list.
const Asked = createContext<GoToPageProps>({ open: false, onOpenChange: () => undefined })

/** "Go to page", whose code may still be on its way. Asked for before that, it opens when it comes, unless the person moved on. */
export function GoToPageLater(props: GoToPageProps) {
  return (
    <Asked.Provider value={props}>
      <GoToPage {...props} />
    </Asked.Provider>
  )
}

// Stands in for the list until its code is here, and draws nothing. Next gives `error` when the file could not be fetched,
// and `retry` to fetch it again.
function NotHereYet({ error, retry }: DynamicOptionsLoadingProps) {
  const { open, onOpenChange } = useContext(Asked)
  const isLost = Boolean(error)

  // Asked for after the file was lost: fetch it again. Only `open` may start this, or a lost file would be fetched forever.
  useEffect(() => {
    if (open && isLost) retry?.()
  }, [open])

  // Lost while someone was waiting: forget that they asked, so the next press counts as a new one.
  useEffect(() => {
    if (open && isLost) onOpenChange(false)
  }, [isLost])

  // A press still waiting is also forgotten at the next click or key, and after 8 s: a list that came late would open over
  // a dialog or a form and take the typing. `true` hears the key before the page does, so pressing Ctrl K again still counts.
  useEffect(() => {
    if (!open) return
    const forget = () => onOpenChange(false)
    const timer = setTimeout(forget, 8_000)
    addEventListener('pointerdown', forget, true)
    addEventListener('keydown', forget, true)
    return () => {
      clearTimeout(timer)
      removeEventListener('pointerdown', forget, true)
      removeEventListener('keydown', forget, true)
    }
  }, [open])

  return null
}
