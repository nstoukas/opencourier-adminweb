// Spec 0108 (AC-13, AC-21): New login. The real page, store and RTK Query; only the server, the router and the frame are
// faked.
import { showAs } from '../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../test-utils/listPages'
import { fireEvent, screen } from '@testing-library/react'
import AddLoginRoute from '../../pages/logins/new'

const PASSWORD = 'Zq7!volos-secret'
const TAKEN = 'That email is already used by another account.'

beforeEach(() => {
  resetListPages()
  router.pathname = '/logins/new'
})
afterEach(() => jest.useRealTimers())

const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } })
const create = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Create login' }))
  await pass()
}
function fill(more: Partial<Record<'name' | 'email' | 'password' | 'again', string>> = {}) {
  type('Name', more.name ?? '  Maria K  ')
  type('Email', more.email ?? '  Maria.K@Volos.TEST ')
  fireEvent.click(screen.getByRole('radio', { name: 'Dispatcher: runs the day' }))
  type('New password', more.password ?? PASSWORD)
  type('New password again', more.again ?? more.password ?? PASSWORD)
}
// The words under a box, as a screen reader hears them.
const saidUnder = (label: string) =>
  (box(label).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')

describe('New login (AC-13)', () => {
  it('pressing Create with nothing written says it under each box, focuses the first and sends nothing', async () => {
    await showAs('ADMIN', AddLoginRoute)
    await create()
    for (const label of ['Name', 'Email', 'New password']) {
      expect(saidUnder(label)).toContain('This is needed.')
      expect(box(label)).toHaveAttribute('aria-invalid', 'true')
    }
    // And one more under the role. (The second password box is not asserted here.)
    expect(screen.getAllByText('This is needed.').length).toBeGreaterThanOrEqual(4)
    expect(box('Name')).toHaveFocus()
    expect(server.calls).toEqual([])
  })

  it.each([
    ['Email', { email: 'maria.volos' }, 'Not a valid email address.'],
    ['New password', { password: 'short' }, 'At least 8 characters.'],
    ['New password', { password: 'x'.repeat(73) }, 'At most 72 characters.'],
    ['New password again', { again: 'another-password' }, 'The two passwords do not match.'],
  ])('a wrong %s is said under it, focused, and nothing is sent', async (label, typed, words) => {
    await showAs('ADMIN', AddLoginRoute)
    fill(typed)
    await create()
    expect(saidUnder(label)).toContain(words)
    expect(box(label)).toHaveFocus()
    expect(server.calls).toEqual([])
  })

  it('with no role chosen nothing is sent', async () => {
    await showAs('ADMIN', AddLoginRoute)
    type('Name', 'Maria')
    type('Email', 'maria@volos.test')
    type('New password', PASSWORD)
    type('New password again', PASSWORD)
    await create()
    expect(screen.getByRole('radio', { name: 'Dispatcher: runs the day' })).toHaveFocus()
    expect(server.calls).toEqual([])
  })

  it('sends the name trimmed and the email in lower case, then shows the login once', async () => {
    const shown = await showAs('ADMIN', AddLoginRoute)
    server.answers['dashboardLogins.create'] = () => ({ id: 'u9' })
    fill()
    await create()
    expect(server.asked('dashboardLogins.create')).toEqual([
      [{ displayName: 'Maria K', email: 'maria.k@volos.test', password: PASSWORD, role: 'DISPATCHER' }],
    ])
    expect(screen.getByText('Maria K can sign in')).toBeInTheDocument()
    expect(screen.getByText('maria.k@volos.test')).toBeInTheDocument()
    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create login' })).toBeNull()
    expect(JSON.stringify(shown.store.getState())).not.toContain(PASSWORD)

    // Leaving the page forgets it.
    shown.unmount()
    await showAs('ADMIN', AddLoginRoute)
    expect(screen.queryByText(PASSWORD)).toBeNull()
    expect(box('New password').value).toBe('')
  })

  it('an email already in use is said in a sentence, and what was typed stays', async () => {
    await showAs('ADMIN', AddLoginRoute)
    server.answers['dashboardLogins.create'] = () => {
      throw { statusCode: 409, code: 'COURIER_EMAIL_TAKEN', message: 'taken' }
    }
    fill()
    await create()
    expect(screen.getByRole('alert')).toHaveTextContent(TAKEN)
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(box('Name').value).toBe('  Maria K  ')
    expect(box('Email').value).toBe('Maria.K@Volos.TEST')
    expect(box('New password').value).toBe(PASSWORD)
    expect(screen.queryByText('Maria K can sign in')).toBeNull()
  })
})
