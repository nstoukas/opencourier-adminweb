import { setupListeners } from '@reduxjs/toolkit/query'

// Hidden for less than this, nothing is asked: a quick look at another tab must not use up the backend's limit of 30
// requests a minute per route.
const HIDDEN_AT_LEAST_MS = 5_000

// Row 418: pages stop polling while their tab is hidden (`usePageVisible`), so on return their data can be old. When the
// tab comes back, RTK Query asks again at once for every query on the page that has `refetchOnFocus: true`.
// RTK Query's own version of this also asks each time the window gets the keyboard, which is far too often here, so this
// hands `setupListeners` our own handler. It returns the function that takes the listeners away.
export function refreshOnReturn(dispatch: Parameters<typeof setupListeners>[0]) {
  return setupListeners(dispatch, (send, { onFocus, onFocusLost, onOnline, onOffline }) => {
    let hiddenAt: number | null = document.visibilityState === 'visible' ? null : Date.now()
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now()
        send(onFocusLost())
        return
      }
      const wasLong = hiddenAt !== null && Date.now() - hiddenAt >= HIDDEN_AT_LEAST_MS
      hiddenAt = null
      if (wasLong) send(onFocus())
    }
    const goOnline = () => send(onOnline())
    const goOffline = () => send(onOffline())
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  })
}
