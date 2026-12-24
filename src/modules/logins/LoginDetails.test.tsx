// Spec 0108 (AC-14 to AC-17, AC-19, AC-20, AC-22): one login's page and its dialogs. The real page, store and RTK Query;
// only the server, the router and the frame are faked.
import { showAs } from '../../test-utils/asRole'
import { fail, held, pass, resetListPages, router, server } from '../../test-utils/listPages'
import { fireEvent, screen, within } from '@testing-library/react'
import LoginRoute from '../../pages/logins/[loginId]'

const PASSWORD = 'Zq7!volos-secret'
const MIXED = "This login is also a rider's or a restaurant's, so it can't be changed here."
const ACTIONS = ['Close login', 'Change role', 'Set password', 'Reopen']

let login: Record<string, unknown>
let changes: object[]

beforeEach(() => {
  resetListPages()
  router.pathname = '/logins/[loginId]'
  router.query = { loginId: 'u2' }
  login = {
    id: 'u2',
    label: 'Nikos',
    displayName: 'Nikos',
    email: 'nikos@volos.test',
    role: 'DISPATCHER',
    closedAt: null,
    isMe: false,
    alsoRiderOrRestaurant: false,
  }
  changes = []
  server.answers['dashboardLogins.list'] = () => [{ ...login }]
  server.answers['dashboardLogins.changes'] = () => changes
})
afterEach(() => jest.useRealTimers())

async function show(language: 'en' | 'el' = 'en') {
  const shown = await showAs('ADMIN', LoginRoute, language)
  await pass()
  return shown
}
const buttonsShown = () => ACTIONS.filter((name) => screen.queryByRole('button', { name }) !== null)
async function press(name: string, inside?: HTMLElement) {
  const button = (inside ? within(inside) : screen).getByRole('button', { name })
  button.focus()
  fireEvent.click(button)
  // Twice: a closing dialog gives the keyboard back on a timer that is set only once React has drawn it closed.
  await pass(10)
  await pass(10)
}
const dialog = () => screen.queryByRole('alertdialog') ?? screen.queryByRole('dialog')
const typePasswords = (password: string, again = password) => {
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('New password again'), { target: { value: again } })
}

describe('what a login’s page offers (AC-17, AC-22)', () => {
  it('your own login says so and has no such buttons', async () => {
    login.isMe = true
    await show()
    expect(screen.getByText('This is you')).toBeInTheDocument()
    expect(buttonsShown()).toEqual([])
  })

  it('a login that is also a rider’s or a restaurant’s says why and has no buttons', async () => {
    login.alsoRiderOrRestaurant = true
    await show()
    expect(screen.getByText(MIXED)).toBeInTheDocument()
    expect(buttonsShown()).toEqual([])
  })

  it('an open one has Close, Change role and Set password', async () => {
    await show()
    expect(buttonsShown()).toEqual(['Close login', 'Change role', 'Set password'])
  })

  it('a closed one has only Reopen', async () => {
    login.closedAt = '2026-12-01T10:00:00.000Z'
    await show()
    expect(buttonsShown()).toEqual(['Reopen'])
  })

  it('an address that is no login says it was not found', async () => {
    router.query = { loginId: 'nobody' }
    await show()
    expect(screen.getByText('This login was not found.')).toBeInTheDocument()
    expect(buttonsShown()).toEqual([])
    expect(server.asked('dashboardLogins.changes')).toEqual([])
  })
})

describe('Close (AC-14)', () => {
  it('asks first, and Cancel sends nothing and gives the keyboard back', async () => {
    await show()
    await press('Close login')
    expect(dialog()).toHaveTextContent('Close the login of Nikos?')
    expect(server.asked('dashboardLogins.close')).toEqual([])
    await press('Cancel', (dialog() as HTMLElement))
    expect(dialog()).toBeNull()
    expect(server.asked('dashboardLogins.close')).toEqual([])
    expect(screen.getByRole('button', { name: 'Close login' })).toHaveFocus()
  })

  it('on yes closes this login, says so, and the page turns to Reopen with the keyboard on it', async () => {
    await show()
    server.answers['dashboardLogins.close'] = () => {
      login.closedAt = '2026-12-23T18:14:00.000Z'
    }
    await press('Close login')
    await press('Close login', (dialog() as HTMLElement))
    expect(server.asked('dashboardLogins.close')).toEqual([['u2']])
    expect(dialog()).toBeNull()
    expect(screen.getAllByText('The login of Nikos is closed.').length).toBeGreaterThan(0)
    expect(buttonsShown()).toEqual(['Reopen'])
    expect(screen.getByRole('button', { name: 'Reopen' })).toHaveFocus()
  })

  it('stays open on a refusal, with the server’s words', async () => {
    await show()
    server.answers['dashboardLogins.close'] = () => {
      throw { statusCode: 409, code: 'DASHBOARD_LOGIN_ALREADY_CLOSED', message: 'x' }
    }
    await press('Close login')
    await press('Close login', (dialog() as HTMLElement))
    expect(within((dialog() as HTMLElement)).getByRole('alert')).toHaveTextContent('This login is already closed.')
  })

  it('cannot be sent twice while the first is on its way', async () => {
    await show()
    server.answers['dashboardLogins.close'] = held().answer
    await press('Close login')
    await press('Close login', (dialog() as HTMLElement))
    fireEvent.click(within((dialog() as HTMLElement)).getByRole('button', { name: /Close login/ }))
    await pass()
    expect(server.asked('dashboardLogins.close')).toHaveLength(1)
    expect(dialog()).not.toBeNull()
  })
})

describe('Change role (AC-16)', () => {
  it.each([
    ['DISPATCHER', 'ADMIN', 'Make Nikos: Admin?'],
    ['ADMIN', 'DISPATCHER', 'Make Nikos: Dispatcher?'],
  ])('a %s is asked about becoming %s, and only yes sends it', async (from, to, question) => {
    login.role = from
    server.answers['dashboardLogins.changeRole'] = () => undefined
    await show()
    await press('Change role')
    expect(dialog()).toHaveTextContent(question)
    expect(server.asked('dashboardLogins.changeRole')).toEqual([])
    await press('Change role', (dialog() as HTMLElement))
    expect(server.asked('dashboardLogins.changeRole')).toEqual([['u2', to]])
    expect(dialog()).toBeNull()
    expect(screen.getByRole('button', { name: 'Change role' })).toHaveFocus()
  })

  it('stays open on a refusal', async () => {
    await show()
    server.answers['dashboardLogins.changeRole'] = () => {
      throw { statusCode: 409, code: 'DASHBOARD_LOGIN_SAME_ROLE', message: 'x' }
    }
    await press('Change role')
    await press('Change role', (dialog() as HTMLElement))
    expect(within((dialog() as HTMLElement)).getByRole('alert')).toHaveTextContent('This login already has that role.')
  })
})

describe.each([
  ['Set password', 'dashboardLogins.setPassword', 'New password for Nikos', null],
  ['Reopen', 'dashboardLogins.reopen', 'Reopen the login of Nikos', '2026-12-01T10:00:00.000Z'],
])('%s (AC-15, AC-19)', (action, call, title, closedAt) => {
  beforeEach(() => {
    login.closedAt = closedAt
    server.answers[call] = () => undefined
  })
  const submit = () => press(action, (dialog() as HTMLElement))

  it('asks for the password twice and sends nothing while it is missing or different', async () => {
    await show()
    await press(action)
    expect(dialog()).toHaveTextContent(title)
    await submit()
    expect(screen.getByLabelText('New password')).toHaveFocus()
    typePasswords(PASSWORD, 'something-else')
    await submit()
    expect(screen.getByLabelText('New password again')).toHaveFocus()
    expect(dialog()).toHaveTextContent('The two passwords do not match.')
    expect(server.asked(call)).toEqual([])
  })

  it('sends it for this login, closes, and leaves no password behind', async () => {
    const shown = await show()
    await press(action)
    typePasswords(PASSWORD)
    await submit()
    expect(server.asked(call)).toEqual([['u2', PASSWORD]])
    expect(dialog()).toBeNull()
    expect(screen.getByRole('button', { name: action })).toHaveFocus()
    expect(document.body.innerHTML).not.toContain(PASSWORD)
    expect(JSON.stringify(shown.store.getState())).not.toContain(PASSWORD)
    await press(action)
    expect(screen.getByLabelText('New password')).toHaveValue('')
  })

  it('stays open on a refusal with its words', async () => {
    server.answers[call] = fail(500, 'The server is resting.')
    await show()
    await press(action)
    typePasswords(PASSWORD)
    await submit()
    expect(within((dialog() as HTMLElement)).getByRole('alert')).toHaveTextContent('The server is resting.')
    expect(screen.getByLabelText('New password')).toHaveValue(PASSWORD)
  })

  it('Cancel forgets what was typed and gives the keyboard back', async () => {
    const shown = await show()
    await press(action)
    typePasswords(PASSWORD)
    await press('Cancel', (dialog() as HTMLElement))
    expect(dialog()).toBeNull()
    expect(server.asked(call)).toEqual([])
    expect(screen.getByRole('button', { name: action })).toHaveFocus()
    expect(JSON.stringify(shown.store.getState())).not.toContain(PASSWORD)
    await press(action)
    expect(screen.getByLabelText('New password')).toHaveValue('')
  })
})

describe('the changes of a login, in words (AC-20)', () => {
  const change = (kind: string, createdAt: string, more: object = {}) => ({
    kind,
    createdAt,
    actorLabel: 'Eleni',
    oldRole: null,
    newRole: null,
    ...more,
  })
  beforeEach(() => {
    // Newest first, as the server sends them.
    changes = [
      change('PASSWORD_SET', '2026-12-20T10:00:00.000Z'),
      change('REOPENED', '2026-12-19T10:00:00.000Z'),
      change('CLOSED', '2026-12-18T10:00:00.000Z'),
      change('ROLE_CHANGED', '2026-12-17T10:00:00.000Z', { oldRole: 'ADMIN', newRole: 'DISPATCHER' }),
      change('CREATED', '2026-12-16T10:00:00.000Z', { newRole: 'ADMIN' }),
    ]
  })

  it.each([
    ['en', ['New password', 'Reopened', 'Closed', 'Role: Admin → Dispatcher', 'Created as Admin']],
    [
      'el',
      ['Νέος κωδικός', 'Άνοιγμα ξανά', 'Κλείσιμο', 'Ρόλος: Διαχειριστής → Συντονιστής', 'Δημιουργία ως Διαχειριστής'],
    ],
  ] as const)('in %s, newest first, with who did each', async (language, words) => {
    await show(language)
    expect(server.asked('dashboardLogins.changes')).toEqual([['u2']])
    // Only the Changes card: the buttons above it share some of these words.
    const heading = screen.getByRole('heading', { name: language === 'en' ? 'Changes' : 'Αλλαγές' })
    const card = heading.parentElement?.parentElement as HTMLElement
    const text = card.textContent ?? ''
    const places = words.map((word) => text.indexOf(word))
    expect(places).not.toContain(-1)
    expect(places).toEqual([...places].sort((a, b) => a - b))
    expect(within(card).getAllByText(/Eleni/)).toHaveLength(5)
  })

  it('a list that will not load is said, not shown as empty', async () => {
    server.answers['dashboardLogins.changes'] = fail(500)
    await show()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the changes.')
    expect(screen.queryByText('No changes yet.')).toBeNull()
  })
})
