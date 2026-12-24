// The real admin frame (DefaultLayout, its menu, Go to page, badges and SosAlerts) for the spec 0098 tests. Only the
// network (the API hooks, the chat socket), the router and browser pieces are faked. Import this before anything else
// from the app, so the mocks are in place when the app's modules load.
import React from 'react'
import { render, type RenderResult } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '../redux/store'
import { DefaultLayout } from '../components/layouts/DefaultLayout'
import { setAccessToken } from '../modules/auth/slices/authSlice'
import { createI18n } from '../i18n/createI18n'
import { RoleContext } from '../modules/auth/role'
import type { DashboardRole } from '../backend-admin-sdk'

/** What the faked router and server answer. A test changes a field and renders (or renders again). */
export const frame = {
  pathname: '/',
  // As Next's: a promise that resolves once the new page is drawn.
  push: jest.fn((..._: unknown[]) => Promise.resolve()),
  coopName: 'Volos Couriers',
  chat: {} as object,
  reviews: {} as object,
  splits: {} as object,
  retention: {} as object,
  dataRequests: {} as object,
  sos: {} as object,
  me: {} as object,
  // Who is signed in (spec 0108); null while the server has not said.
  role: 'ADMIN' as DashboardRole | null,
}

export function resetFrame() {
  window.localStorage.clear()
  document.documentElement.removeAttribute('style')
  frame.pathname = '/'
  frame.push = jest.fn((..._: unknown[]) => Promise.resolve())
  frame.coopName = 'Volos Couriers'
  frame.chat = { data: { count: 0 } }
  frame.reviews = { data: { open: 0, overdue: 0 } }
  frame.splits = { data: { open: 0 } }
  frame.retention = { data: { jobs: [], warning: false, deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null } } }
  frame.dataRequests = { data: { dueSoon: 0, overdue: 0 } }
  frame.sos = { data: [] }
  frame.me = { data: { email: 'admin@example.test', displayName: 'Eleni' } }
  frame.role = 'ADMIN'
}

jest.mock('next/navigation', () => ({ usePathname: () => frame.pathname }))
jest.mock('next/router', () => {
  const router = { push: (...args: unknown[]) => frame.push(...args) }
  return { __esModule: true, default: router, ...router, useRouter: () => router }
})
jest.mock('socket.io-client', () => ({ io: () => ({ on: jest.fn(), off: jest.fn(), removeAllListeners: jest.fn(), disconnect: jest.fn(), io: { on: jest.fn() } }) }))
jest.mock('../api/configApi', () => ({ useGetDispatchSettingsQuery: () => ({ data: { coopName: frame.coopName } }) }))
jest.mock('../api/chatApi', () => ({
  chatApi: { util: { invalidateTags: () => ({ type: 'test/invalidate' }) } },
  useGetChatUnreadCountQuery: () => frame.chat,
}))
jest.mock('../api/reviewRequestApi', () => ({ useGetReviewRequestCountQuery: () => frame.reviews }))
jest.mock('../api/splitRequestApi', () => ({ useGetSplitRequestCountQuery: () => frame.splits }))
jest.mock('../api/retentionRunApi', () => ({ useGetRetentionRunsQuery: () => frame.retention }))
jest.mock('../api/dataRequestApi', () => ({ useGetDataRequestsDueQuery: () => frame.dataRequests }))
jest.mock('../api/sosApi', () => ({ useGetCurrentSosQuery: () => ({ refetch: jest.fn(), ...frame.sos }) }))
jest.mock('../api/authApi', () => ({
  useGetMeQuery: () => frame.me,
  useSetDisplayNameMutation: () => [jest.fn(), { isLoading: false }],
  useSetLanguageMutation: () => [jest.fn(), { isLoading: false }],
  useChangeOwnPasswordMutation: () => [jest.fn(), { isLoading: false }],
}))

// Written out, because `next build` cannot name the type of a dependency's dependency.
type RenderedFrame = RenderResult & { store: ReturnType<typeof makeStore>; again: (node?: React.ReactNode) => void }

export function renderFrame(children: React.ReactNode = <p>Page content</p>, { language = 'en' as 'en' | 'el', fillViewport = false } = {}): RenderedFrame {
  const store = makeStore()
  store.dispatch(setAccessToken('test-token'))
  const i18n = createI18n(language)
  const tree = (node: React.ReactNode) => (
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>
        <RoleContext.Provider value={frame.role}>
          <DefaultLayout fillViewport={fillViewport}>{node}</DefaultLayout>
        </RoleContext.Provider>
      </I18nextProvider>
    </Provider>
  )
  const view = render(tree(children))
  // A new element each time, so React draws the frame again with what `frame` says now.
  return { ...view, store, again: (node: React.ReactNode = children) => view.rerender(tree(node)) }
}
