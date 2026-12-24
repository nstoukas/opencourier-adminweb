// Spec 0108 (AC-13, AC-22): the Logins list. The real page, store and RTK Query; only the server, the router and the
// frame are faked.
import { showAs } from '../../test-utils/asRole'
import { resetListPages, router, server } from '../../test-utils/listPages'
import { fireEvent, screen, within } from '@testing-library/react'
import LoginsRoute from '../../pages/logins'

const login = (more: object) => ({
  id: 'u1',
  label: 'eleni@volos.test',
  displayName: 'Eleni',
  email: 'eleni@volos.test',
  role: 'ADMIN',
  closedAt: null,
  isMe: false,
  alsoRiderOrRestaurant: false,
  ...more,
})

beforeEach(() => {
  resetListPages()
  router.pathname = '/logins'
  server.answers['dashboardLogins.list'] = () => [
    login({ isMe: true }),
    login({ id: 'u2', displayName: null, label: 'nikos@volos.test', email: 'nikos@volos.test', role: 'DISPATCHER' }),
    login({ id: 'u3', displayName: 'Maria', email: 'maria@volos.test', closedAt: '2026-12-01T10:00:00.000Z' }),
  ]
})
afterEach(() => jest.useRealTimers())

const rowOf = (text: string) => (screen.getAllByText(text)[0] as HTMLElement).closest('tr') as HTMLElement

describe('the Logins list (AC-13)', () => {
  it('shows name, email, role, which one is closed and which one is you, in the server’s order', async () => {
    await showAs('ADMIN', LoginsRoute)
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    // A list of three, written as three so TypeScript knows each is there.
    const [first, second, third] = rows as [HTMLElement, HTMLElement, HTMLElement]
    expect(within(first).getByText('Eleni')).toBeInTheDocument()
    expect(within(first).getByText('This is you')).toBeInTheDocument()
    expect(within(first).getByText('Admin')).toBeInTheDocument()
    // With no name set, what the records show.
    expect(within(second).getAllByText('nikos@volos.test').length).toBe(2)
    expect(within(second).getByText('Dispatcher')).toBeInTheDocument()
    expect(within(second).queryByText('Closed')).toBeNull()
    expect(within(third).getByText('Closed')).toBeInTheDocument()
    expect(within(third).getByText('maria@volos.test')).toBeInTheDocument()
  })

  it('leads to New login and to a login’s own page', async () => {
    await showAs('ADMIN', LoginsRoute)
    expect(screen.getByRole('link', { name: 'New login' })).toHaveAttribute('href', '/logins/new')
    fireEvent.click(within(rowOf('Maria')).getByRole('button', { name: 'Open' }))
    expect(router.push).toHaveBeenCalledWith({ pathname: '/logins/[loginId]', query: { loginId: 'u3' } })
  })
})
