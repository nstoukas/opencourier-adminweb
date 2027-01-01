// Row 438: Moving between two real admin routes through _app.tsx's getLayout step keeps the
// same menu DOM node, its counts, and the one running SOS ticker instead of rebuilding the frame.
import { frame, resetFrame } from '@/test-utils/adminFrame'
import React from 'react'
import { act, render, screen, within } from '@testing-library/react'
import { useRouter } from 'next/router'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { RoleContext } from '@/modules/auth/role'
import { fakeServer, ok } from '@/test-utils/fakeServer'
import type { NextPageWithLayout } from '@/pages/_app'
import OrdersPage from '@/pages/deliveries'
import CouriersPage from '@/pages/couriers'
import { startSosTicker } from '@/modules/sos/sosAlerts'

// Replace only startSosTicker so the real SosAlerts component runs and we can count ticker starts.
jest.mock('@/modules/sos/sosAlerts', () => {
  const actual = jest.requireActual('@/modules/sos/sosAlerts')
  return {
    ...actual,
    startSosTicker: jest.fn(),
  }
})

const mockStartSosTicker = startSosTicker as jest.Mock

const server = fakeServer()

// Mirrors _app.tsx's layout step: pages that export getLayout share one DefaultLayout slot in React.
function AppWithLayout({ Component }: { Component: NextPageWithLayout }) {
  const getLayout = Component.getLayout ?? ((page) => page)
  return <>{getLayout(<Component />)}</>
}

describe('the admin frame stays mounted across real page changes (row 438)', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    resetFrame()
    frame.chat = { data: { count: 4 } }
    // RTK Query's real refetch is stable across renders; adminFrame's default makes a new jest.fn() per render.
    frame.sos = { data: [], refetch: jest.fn() }
    server.answer = (req) => {
      if (req.path.endsWith('/weather-supplement')) {
        return ok({ percentSetting: 20, current: null })
      }
      if (req.path.endsWith('/dispatch-stop')) {
        return ok({ active: false, stop: null })
      }
      return ok({ data: [], pagination: { totalItems: 0, currentPage: 1, totalPages: 1 } })
    }
  })

  it('moving from Deliveries to Couriers keeps the exact menu DOM node, its badge node, and starts the SOS ticker only once', async () => {
    const stopTicker = jest.fn()
    mockStartSosTicker.mockReset()
    mockStartSosTicker.mockReturnValue(stopTicker)

    // Deliveries reads query, isReady and pathname from next/router; give the faked router those fields.
    Object.assign(useRouter(), {
      pathname: '/deliveries',
      query: {},
      isReady: true,
      replace: jest.fn(() => Promise.resolve(true)),
    })
    frame.pathname = '/deliveries'

    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))
    const i18n = createI18n('en')

    const tree = (Page: NextPageWithLayout) => (
      <Provider store={store}>
        <I18nextProvider i18n={i18n}>
          <RoleContext.Provider value="ADMIN">
            <AppWithLayout Component={Page} />
          </RoleContext.Provider>
        </I18nextProvider>
      </Provider>
    )

    const view = render(tree(OrdersPage))
    // Let initial route queries settle cleanly inside act.
    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.getByRole('heading', { level: 1, name: 'Deliveries' })).toBeInTheDocument()
    const menuOnDeliveries = screen.getByRole('navigation', { name: 'Main' })
    const messagesLinkBefore = within(menuOnDeliveries).getByRole('link', { name: /^Messages/ })
    const badgeBefore = within(messagesLinkBefore).getByRole('img')
    expect(badgeBefore).toHaveTextContent('4')
    expect(mockStartSosTicker).toHaveBeenCalledTimes(1)
    expect(stopTicker).not.toHaveBeenCalled()

    // Navigate to Couriers through the same _app.tsx getLayout slot.
    frame.pathname = '/couriers'
    Object.assign(useRouter(), { pathname: '/couriers' })
    view.rerender(tree(CouriersPage))
    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.getByRole('heading', { level: 1, name: 'Couriers' })).toBeInTheDocument()
    const menuOnCouriers = screen.getByRole('navigation', { name: 'Main' })
    const messagesLinkAfter = within(menuOnCouriers).getByRole('link', { name: /^Messages/ })
    const badgeAfter = within(messagesLinkAfter).getByRole('img')

    // Exact same DOM objects: React kept DefaultLayout mounted instead of tearing it down.
    expect(menuOnCouriers).toBe(menuOnDeliveries)
    expect(badgeAfter).toBe(badgeBefore)
    expect(badgeAfter).toHaveTextContent('4')

    // The SOS ticker stayed running and was never stopped or restarted.
    expect(mockStartSosTicker).toHaveBeenCalledTimes(1)
    expect(stopTicker).not.toHaveBeenCalled()
  })
})
