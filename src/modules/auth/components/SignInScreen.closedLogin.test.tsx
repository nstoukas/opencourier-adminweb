// Spec 0108 (AC-1, AC-14): the sign in card, with the real login call and SDK. Only `fetch` and the router are faked.
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fakeServer, ok, refused } from '../../../test-utils/fakeServer'
import { createI18n } from '../../../i18n/createI18n'
import { makeStore } from '../../../redux/store'
import { SignInScreen } from './SignInScreen'

const mockGoHome = jest.fn()
jest.mock('../../../hooks/useAdminPageNavigator', () => ({ useAdminPageNavigator: () => ({ goHome: mockGoHome }) }))

const server = fakeServer()
beforeEach(() => jest.clearAllMocks())

function signIn(language: 'en' | 'el') {
  const store = makeStore()
  const view = render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <SignInScreen />
      </I18nextProvider>
    </Provider>,
  )
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'd@coop.gr' } })
  fireEvent.change(view.container.querySelector('input[type="password"]') as Element, { target: { value: 'password-1' } })
  fireEvent.click(screen.getByRole('button', { name: language === 'en' ? 'Sign In' : 'Σύνδεση' }))
  return store
}

it.each([
  ['en', 'This login is closed. Ask an admin.'],
  ['el', 'Ο λογαριασμός είναι κλειστός. Μιλήστε με έναν διαχειριστή.'],
] as const)('a closed login is told so (%s)', async (language, sentence) => {
  server.answer = () => refused(403, 'LOGIN_CLOSED', 'This login is closed. Ask an admin.')

  const store = signIn(language)

  expect(await screen.findByRole('alert')).toHaveTextContent(sentence)
  expect(store.getState().auth.accessToken).toBeFalsy()
  expect(mockGoHome).not.toHaveBeenCalled()
})

it('any other 403 is the wrong email or password', async () => {
  server.answer = () => refused(403)

  signIn('en')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent("That email and password don't match.")
  expect(alert).not.toHaveTextContent('closed')
})

it('a dispatcher signs in on the same card', async () => {
  server.answer = () => ok({ id: 'd1', role: ['DISPATCHER'], email: 'd@coop.gr', session: { accessToken: 'dispatch-token' } })

  const store = signIn('en')

  await waitFor(() => expect(mockGoHome).toHaveBeenCalledTimes(1))
  expect(store.getState().auth.accessToken).toBe('dispatch-token')
  expect(server.sent[0]).toMatchObject({ method: 'POST', path: '/api/admin/v1/auth/login' })
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
