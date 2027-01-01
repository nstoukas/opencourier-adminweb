// Row 391: a wrong address. The real page in the real frame; the frame's network and router are faked.
import { frame, resetFrame } from '../../test-utils/adminFrame'
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { useRouter } from 'next/router'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import Page from '../../pages/404'
import { NotFoundPage } from './NotFoundPage'
import { RoleGuard } from '../../modules/auth/components/RoleGuard'
import { createI18n } from '../../i18n/createI18n'
import { makeStore } from '../../redux/store'
import { setAccessToken } from '../../modules/auth/slices/authSlice'

beforeEach(() => {
  resetFrame()
  frame.pathname = '/404'
})

function show(node: React.ReactNode, language: 'en' | 'el' = 'en') {
  const store = makeStore()
  store.dispatch(setAccessToken('token'))
  render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>{node}</I18nextProvider>
    </Provider>,
  )
}

describe('the page for a wrong address (row 391)', () => {
  it.each([
    ['en', 'There is no such page', 'The link may be old or mistyped.', 'Go to Dispatch'],
    ['el', 'Δεν υπάρχει τέτοια σελίδα', 'Ο σύνδεσμος ίσως είναι παλιός ή λάθος.', 'Στον Συντονισμό'],
  ] as const)('%s: a heading, a line and one way back, inside the admin frame via Page.getLayout', (language, title, line, back) => {
    // Row 438: _app.tsx wraps the page through Page.getLayout so the frame stays in place.
    expect(Page.getLayout).toBeDefined()
    show(<>{Page.getLayout?.(<Page />)}</>, language)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByText(line)).toBeInTheDocument()
    const main = within(screen.getByRole('main'))
    const links = main.getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([[back, '/']])
    // The menu is there beside it.
    expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link').length).toBeGreaterThan(1)
  })

  it('is what pages/404 shows, with no getInitialProps (Next refuses one on 404)', () => {
    expect(Page).toBe(NotFoundPage)
    expect((Page as { getInitialProps?: unknown }).getInitialProps).toBeUndefined()
  })

  it('a dispatcher sees this page, not "Only admins can open this page"', () => {
    // RoleGuard reads the route from the router; the frame's faked one has none until it is given one.
    Object.assign(useRouter(), { pathname: '/404' })
    frame.me = { data: { id: 'me', role: ['DISPATCHER'], email: 'd@coop.gr', displayName: 'Eleni' } }
    show(
      <RoleGuard>
        {NotFoundPage.getLayout?.(<NotFoundPage />)}
      </RoleGuard>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'There is no such page' })).toBeInTheDocument()
    expect(screen.queryByText('Only admins can open this page')).toBeNull()
  })
})
