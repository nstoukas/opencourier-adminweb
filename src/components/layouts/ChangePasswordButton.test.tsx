// Spec 0108 (AC-18): your own password from the menu, with the real call and SDK. Only `fetch` and the toast are faked.
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fakeServer, ok, refused } from '../../test-utils/fakeServer'
import { makeStore } from '../../redux/store'
import { createI18n } from '../../i18n/createI18n'
import { setAccessToken } from '../../modules/auth/slices/authSlice'
import { SidebarProvider } from '../../admin-web-components'
import { ChangePasswordButton } from './ChangePasswordButton'

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

const server = fakeServer()
beforeEach(() => jest.clearAllMocks())

function open() {
  const store = makeStore()
  store.dispatch(setAccessToken('old-token'))
  render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n('en')}>
        <SidebarProvider>
          <ChangePasswordButton />
        </SidebarProvider>
      </I18nextProvider>
    </Provider>,
  )
  const opener = screen.getByRole('button', { name: 'Change password' })
  fireEvent.click(opener)
  return { store, opener }
}

const box = (label: string) => screen.getByLabelText(label)
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } })
const fill = (current: string, password: string, again = password) => {
  type('Current password', current)
  type('New password', password)
  type('New password again', again)
}
// As a person does: the keyboard is on the dialog's own button when they press it, so a box that has the focus afterwards
// was given it (the dialog opens with it in the first box).
const send = () => {
  const button = screen.getAllByRole('button', { name: 'Change password', hidden: true }).find((each) => each.closest('form'))
  ;(button as HTMLElement).focus()
  fireEvent.click(button as HTMLElement)
}

it.each([
  ['nothing typed', ['', '', ''], 'Current password', 'This is needed.'],
  ['no new password', ['old-password', '', ''], 'New password', 'This is needed.'],
  ['a new password of 7', ['old-password', 'short-7', 'short-7'], 'New password', 'At least 8 characters.'],
  ['not typed again', ['old-password', 'new-password', ''], 'New password again', 'This is needed.'],
  ['two different', ['old-password', 'new-password', 'new-passwore'], 'New password again', 'The two passwords do not match.'],
] as const)('%s: says it under the box, goes there and sends nothing', (_name, [current, password, again], label, words) => {
  open()
  fill(current, password, again)

  send()

  expect(box(label)).toHaveAccessibleDescription(words)
  expect(box(label)).toBeInvalid()
  expect(box(label)).toHaveFocus()
  expect(server.sent).toEqual([])
})

it('a wrong current password is said at its box, and keeps you signed in', async () => {
  server.answer = () => refused(403, 'ACCOUNT_WRONG_CURRENT_PASSWORD', 'Wrong')
  const { store } = open()
  fill('not-my-password', 'new-password')

  send()

  await waitFor(() => expect(box('Current password')).toHaveAccessibleDescription('Your current password is not right.'))
  expect(box('Current password')).toHaveFocus()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(store.getState().auth.accessToken).toBe('old-token')
  expect(mockToast).not.toHaveBeenCalled()
})

it.each([
  ['too many tries', 429, 'ERROR', 'Too many tries in a row. Wait a minute, then try again.'],
  ['a rider’s login too', 409, 'DASHBOARD_LOGIN_MIXED', "This login is also a rider's or a restaurant's, so it can't be changed here."],
])('%s: said over the form, which keeps what was typed', async (_name, status, code, words) => {
  server.answer = () => refused(status, code, 'from the server')
  const { store } = open()
  fill('old-password', 'new-password')

  send()

  expect(await screen.findByRole('alert')).toHaveTextContent(words)
  expect(box('New password')).toHaveValue('new-password')
  expect(store.getState().auth.accessToken).toBe('old-token')
})

it('a change takes the new token, says so, closes and gives the focus back', async () => {
  server.answer = () => ok({ id: 'me', role: ['DISPATCHER'], email: 'd@coop.gr', session: { accessToken: 'new-token' } })
  const { store, opener } = open()
  fill('old-password', 'new-password')

  send()

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(store.getState().auth.accessToken).toBe('new-token')
  expect(mockToast).toHaveBeenCalledWith({ title: 'Password changed' })
  await waitFor(() => expect(opener).toHaveFocus())
})

it('closing forgets what was typed and gives the focus back', async () => {
  const { opener } = open()
  fill('old-password', 'new-password')

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await waitFor(() => expect(opener).toHaveFocus())
  fireEvent.click(opener)
  for (const label of ['Current password', 'New password', 'New password again']) expect(box(label)).toHaveValue('')
})
