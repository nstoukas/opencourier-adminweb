// Spec 0104 (AC-13 to AC-18): the Add courier page, with the rules of spec 0013 that still stand. The real page over
// a real Redux store and the real RTK Query; only the server, the router and the admin frame are faked.
// listPages goes first: its fakes must be in place before the page loads.
import { fail, held, pass, resetListPages, router, server, showPage } from '../../test-utils/listPages'
import React from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import AddCourierRoute from '../../pages/couriers/new'
import { Toaster } from '../../admin-web-components'

// Fails with words when something that must be there is not.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('not there')
  return value
}

type Language = 'en' | 'el'
type Box = 'firstName' | 'lastName' | 'phone' | 'email' | 'password' | 'confirm'
const BOXES: Box[] = ['firstName', 'lastName', 'phone', 'email', 'password', 'confirm']

const WORDS = {
  en: {
    labels: {
      firstName: 'First name',
      lastName: 'Last name',
      phone: 'Phone',
      email: 'Email (their login)',
      password: 'Password',
      confirm: 'Password again',
    },
    create: 'Create courier',
    needed: 'This is needed.',
    phone: 'A plus and 8 to 15 digits, e.g. +30 690 000 0000.',
    email: 'Not a valid email address.',
    short: 'At least 8 characters.',
    long: 'At most 72 characters.',
    mismatch: 'The two passwords do not match.',
    saveFailed: 'The rider could not be created. Please try again.',
    worked: 'Kostas Oikonomou can log in',
    copyEmail: 'Copy: Email',
    copyPassword: 'Copy: Password',
    copied: 'Copied',
    copyFailed: 'The browser did not copy. Select the text and copy it yourself.',
    once: 'Copy the password now. It is not shown again.',
    done: 'Done',
    open: 'Open Kostas Oikonomou',
  },
  el: {
    labels: {
      firstName: 'Όνομα',
      lastName: 'Επώνυμο',
      phone: 'Τηλέφωνο',
      email: 'Email (για τη σύνδεση)',
      password: 'Κωδικός πρόσβασης',
      confirm: 'Κωδικός πρόσβασης ξανά',
    },
    create: 'Δημιουργία διανομέα',
    needed: 'Χρειάζεται συμπλήρωση.',
    phone: 'Ένα + και 8 έως 15 ψηφία, π.χ. +30 690 000 0000.',
    email: 'Μη έγκυρη διεύθυνση email.',
    short: 'Τουλάχιστον 8 χαρακτήρες.',
    long: 'Το πολύ 72 χαρακτήρες.',
    mismatch: 'Οι δύο κωδικοί δεν ταιριάζουν.',
    saveFailed: 'Ο διανομέας δεν δημιουργήθηκε. Δοκιμάστε ξανά.',
    worked: 'Kostas Oikonomou: μπορεί πλέον να συνδεθεί',
    copyEmail: 'Αντιγραφή: Email',
    copyPassword: 'Αντιγραφή: Κωδικός πρόσβασης',
    copied: 'Αντιγράφηκε',
    copyFailed: 'Ο περιηγητής δεν αντέγραψε. Επιλέξτε το κείμενο και αντιγράψτε το.',
    once: 'Αντιγράψτε τον κωδικό τώρα. Δεν θα εμφανιστεί ξανά.',
    done: 'Τέλος',
    open: 'Άνοιγμα: Kostas Oikonomou',
  },
}

const PASSWORD = 'Zq7!volos-secret'
const GOOD: Record<Box, string> = {
  firstName: '  Kostas  ',
  lastName: '  Oikonomou  ',
  phone: '+30 690 123 4567',
  email: '  Kostas.Rider@Example.COM  ',
  password: PASSWORD,
  confirm: PASSWORD,
}
// What the server answers. It never sends the password back; the decoy shows the page does not read one from it.
const RIDER = { id: 'courier-new-99', firstName: 'Kostas', lastName: 'Oikonomou', password: 'from-the-server' }

// The page with the toasts beside it, as _app has them.
function PageWithToasts() {
  return (
    <>
      <AddCourierRoute />
      <Toaster />
    </>
  )
}

const writeText = jest.fn((_: string) => Promise.resolve())
function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true })
}

beforeEach(() => {
  resetListPages()
  window.localStorage.clear()
  window.sessionStorage.clear()
  writeText.mockReset()
  writeText.mockImplementation(() => Promise.resolve())
  setClipboard({ writeText })
  server.answers['couriers.createCourier'] = () => RIDER
})
afterEach(() => {
  jest.useRealTimers()
})

const box = (name: Box, language: Language = 'en') =>
  screen.getByLabelText(WORDS[language].labels[name], { selector: 'input' }) as HTMLInputElement
const type = (name: Box, value: string, language: Language = 'en') =>
  fireEvent.change(box(name, language), { target: { value } })
const fill = (values: Partial<Record<Box, string>> = {}, language: Language = 'en') =>
  BOXES.forEach((name) => type(name, { ...GOOD, ...values }[name], language))
const createButton = (language: Language = 'en') => screen.getByRole('button', { name: WORDS[language].create })
async function press(language: Language = 'en') {
  fireEvent.click(createButton(language))
  await pass()
}
const sent = () => server.asked('couriers.createCourier').map((args) => args[0].courierCreateAdminInput)
// The words the box is described by: its problem, or its hint.
const saidUnder = (name: Box, language: Language = 'en') => {
  const id = box(name, language).getAttribute('aria-describedby')
  return id ? present(document.getElementById(id)).textContent : ''
}
const isWrong = (name: Box, language: Language = 'en') => box(name, language).getAttribute('aria-invalid') === 'true'
const wrongBoxes = () => BOXES.filter((name) => isWrong(name))

async function create(language: Language = 'en') {
  const shown = await showPage(PageWithToasts, language)
  fill({}, language)
  await press(language)
  return shown
}

describe.each(['en', 'el'] as const)('the page and its messages, in %s (AC-13, AC-14)', (language) => {
  const words = WORDS[language]

  it('has the way back to Couriers, and Cancel leads back', async () => {
    await showPage(PageWithToasts, language)

    const couriers = language === 'en' ? 'Couriers' : 'Διανομείς'
    const way = screen.getByRole('navigation', { name: language === 'en' ? 'Breadcrumb' : 'Διαδρομή' })
    expect(within(way).getByRole('link', { name: couriers })).toHaveAttribute('href', '/couriers')
    expect(screen.getByRole('link', { name: language === 'en' ? 'Cancel' : 'Άκυρο' })).toHaveAttribute('href', '/couriers')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Create is never grey, and pressed on an empty form says what is needed under every box at once', async () => {
    await showPage(PageWithToasts, language)
    const button = createButton(language)
    expect(button).toBeEnabled()
    expect(button).not.toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByText(words.needed)).not.toBeInTheDocument()

    await press(language)

    expect(screen.getAllByText(words.needed)).toHaveLength(6)
    for (const name of BOXES) {
      expect(isWrong(name, language)).toBe(true)
      expect(saidUnder(name, language)).toBe(words.needed)
    }
    expect(document.activeElement).toBe(box('firstName', language))
    expect(createButton(language)).toBeEnabled()
    expect(sent()).toHaveLength(0)
  })

  it('says each rule under its own box, all together', async () => {
    await showPage(PageWithToasts, language)
    fill({ phone: '6900000000', email: 'notanemail', password: 'short', confirm: 'other' }, language)

    await press(language)

    expect(saidUnder('phone', language)).toBe(words.phone)
    expect(saidUnder('email', language)).toBe(words.email)
    expect(saidUnder('password', language)).toBe(words.short)
    expect(saidUnder('confirm', language)).toBe(words.mismatch)
    expect(isWrong('firstName', language)).toBe(false)
    expect(isWrong('lastName', language)).toBe(false)
    expect(document.activeElement).toBe(box('phone', language))
    expect(sent()).toHaveLength(0)
  })
})

describe('the rules of each box (AC-14)', () => {
  it.each(BOXES.filter((name) => name !== 'password'))('when only %s is empty it alone says it is needed and takes the keyboard', async (name) => {
    await showPage(PageWithToasts)
    fill({ [name]: '' })
    // Start somewhere else, so the move is seen.
    createButton().focus()

    await press()

    expect(wrongBoxes()).toEqual([name])
    expect(saidUnder(name)).toBe(WORDS.en.needed)
    expect(document.activeElement).toBe(box(name))
    expect(sent()).toHaveLength(0)
  })

  it('an empty first password says it is needed, and the filled second one that the two differ', async () => {
    await showPage(PageWithToasts)
    fill({ password: '' })
    createButton().focus()

    await press()

    expect(wrongBoxes()).toEqual(['password', 'confirm'])
    expect(saidUnder('password')).toBe(WORDS.en.needed)
    expect(saidUnder('confirm')).toBe(WORDS.en.mismatch)
    expect(document.activeElement).toBe(box('password'))
    expect(sent()).toHaveLength(0)
  })

  it.each(['firstName', 'lastName'] as Box[])('a %s of spaces only counts as empty', async (name) => {
    await showPage(PageWithToasts)
    fill({ [name]: '    ' })
    await press()

    expect(saidUnder(name)).toBe(WORDS.en.needed)
    expect(sent()).toHaveLength(0)
  })

  it('shows no message while typing, only after Create is pressed', async () => {
    await showPage(PageWithToasts)
    fill({ phone: '69', email: 'x', password: 'abc', confirm: 'abd' })

    expect(wrongBoxes()).toEqual([])
    for (const words of [WORDS.en.phone, WORDS.en.email, WORDS.en.short, WORDS.en.mismatch]) {
      expect(screen.queryByText(words)).not.toBeInTheDocument()
    }
  })

  it('takes the message of the box typed in away, and leaves the others', async () => {
    await showPage(PageWithToasts)
    await press()

    type('firstName', 'K')
    expect(wrongBoxes()).toEqual(['lastName', 'phone', 'email', 'password', 'confirm'])

    type('phone', '6')
    expect(wrongBoxes()).toEqual(['lastName', 'email', 'password', 'confirm'])
    // Still not right, and still nothing said until Create is pressed again.
    expect(screen.queryByText(WORDS.en.phone)).not.toBeInTheDocument()

    await press()
    expect(saidUnder('phone')).toBe(WORDS.en.phone)
  })

  it('typing in one box does not take away the message that another is needed', async () => {
    await showPage(PageWithToasts)
    await press()

    type('password', 'abc')

    // The second password box was not typed in and is still empty.
    expect(saidUnder('confirm')).toBe(WORDS.en.needed)
    expect(isWrong('confirm')).toBe(true)
  })

  it('a password of 8 spaces is accepted and sent as typed', async () => {
    await showPage(PageWithToasts)
    const password = ' '.repeat(8)
    fill({ password, confirm: password })
    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].password).toBe(password)
    expect(screen.getByText(WORDS.en.worked)).toBeInTheDocument()
  })

  it.each(['password', 'confirm'] as Box[])('that the two differ stands under the second, and typing in %s takes it away', async (name) => {
    await showPage(PageWithToasts)
    fill({ confirm: 'something-else-1' })
    await press()
    expect(wrongBoxes()).toEqual(['confirm'])
    expect(saidUnder('confirm')).toBe(WORDS.en.mismatch)
    expect(document.activeElement).toBe(box('confirm'))

    type(name, 'typed-again-123')

    expect(screen.queryByText(WORDS.en.mismatch)).not.toBeInTheDocument()
    expect(isWrong('confirm')).toBe(false)
  })

  it.each(['6900000000', '+3069012', '+1234567890123456', '+30 69a 000 0000'])('refuses the phone %s', async (phone) => {
    await showPage(PageWithToasts)
    fill({ phone })
    await press()

    expect(saidUnder('phone')).toBe(WORDS.en.phone)
    expect(sent()).toHaveLength(0)
  })

  it.each([
    ['a'.repeat(7), 'At least 8 characters.'],
    ['a'.repeat(73), 'At most 72 characters.'],
  ])('refuses a password of the wrong length (%#)', async (password, words) => {
    await showPage(PageWithToasts)
    fill({ password, confirm: password })
    await press()

    expect(saidUnder('password')).toBe(words)
    expect(wrongBoxes()).toEqual(['password'])
    expect(sent()).toHaveLength(0)
  })

  it.each([8, 72])('accepts a password of %i characters', async (length) => {
    await showPage(PageWithToasts)
    const password = 'a'.repeat(length)
    fill({ password, confirm: password })
    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].password).toBe(password)
  })

  it('sends trimmed names, the phone without spaces, the email trimmed and lower cased, the password as typed', async () => {
    await showPage(PageWithToasts)
    const password = '  Spaces Kept 1  '
    fill({ password, confirm: password })
    await press()

    expect(sent()).toEqual([
      {
        firstName: 'Kostas',
        lastName: 'Oikonomou',
        phoneNumber: '+306901234567',
        email: 'kostas.rider@example.com',
        password,
      },
    ])
  })
})

describe('the rider phone as people write it (row 384)', () => {
  it.each([
    ['+30 (0)690 000 0000', '+306900000000'],
    ['+30-690-000-0000', '+306900000000'],
    ['(+30) 690.000.0000', '+306900000000'],
    ['+39 06 6982 1234', '+390669821234'],
    ['+1 (555) 123-4567', '+15551234567'],
  ])('takes %s and sends %s', async (phone, kept) => {
    await showPage(PageWithToasts)
    fill({ phone })
    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].phoneNumber).toBe(kept)
  })

  describe.each(['en', 'el'] as const)('in %s', (language) => {
    it.each(['+30 (0)690 000 000', '+30 00 690 000 0000', '+0306900000000', '690-000-0000'])(
      'refuses %s with the page words and sends nothing',
      async (phone) => {
        await showPage(PageWithToasts, language)
        fill({ phone }, language)
        await press(language)

        expect(saidUnder('phone', language)).toBe(WORDS[language].phone)
        expect(sent()).toHaveLength(0)
      },
    )
  })
})

describe('a refusal of the server (AC-15)', () => {
  const TAKEN = 'That phone is already used by another rider.'

  it('stands in a red box above the fields, takes the keyboard, and what was typed stays', async () => {
    server.answers['couriers.createCourier'] = fail(400, TAKEN)
    await create()

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(TAKEN)
    expect(alert.className).toContain('text-destructive')
    expect(document.activeElement).toBe(alert)
    expect(alert.compareDocumentPosition(box('firstName')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A box of type email shows its value without the outer spaces.
    for (const name of BOXES) expect(box(name)).toHaveValue(name === 'email' ? GOOD.email.trim() : GOOD[name])
    expect(screen.queryByText(WORDS.en.worked)).not.toBeInTheDocument()
  })

  it('takes the keyboard again when the same refusal comes back', async () => {
    server.answers['couriers.createCourier'] = fail(400, TAKEN)
    await create()
    box('email').focus()

    await press()

    expect(sent()).toHaveLength(2)
    expect(document.activeElement).toBe(screen.getByRole('alert'))
  })

  it.each(['en', 'el'] as const)('says its own sentence when the server sent none (%s)', async (language) => {
    server.answers['couriers.createCourier'] = () => {
      throw new TypeError('Failed to fetch')
    }
    await create(language)

    expect(screen.getByRole('alert')).toHaveTextContent(WORDS[language].saveFailed)
    expect(screen.getByRole('alert')).not.toHaveTextContent('Failed to fetch')
  })

  it('lets the admin correct it and send again', async () => {
    server.answers['couriers.createCourier'] = fail(400, TAKEN)
    await create()
    server.answers['couriers.createCourier'] = () => RIDER

    type('phone', '+30 690 999 9999')
    await press()

    expect(sent()[1].phoneNumber).toBe('+306909999999')
    expect(screen.queryByText(TAKEN)).not.toBeInTheDocument()
    expect(screen.getByText(WORDS.en.worked)).toBeInTheDocument()
  })
})

describe('while the rider is being created (AC-16)', () => {
  it('a second press or Enter sends nothing more, and no box can be changed', async () => {
    const waiting = held()
    server.answers['couriers.createCourier'] = waiting.answer
    await showPage(PageWithToasts)
    fill()
    box('confirm').focus()

    // The button's name may gain the spinner's word, so it is kept from before the press.
    const button = createButton()
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.submit(present(button.closest('form')))
    await pass()

    expect(sent()).toHaveLength(1)
    expect(button).toHaveAttribute('aria-disabled', 'true')
    for (const name of BOXES) expect(box(name)).toHaveAttribute('readonly')
    expect(document.activeElement).toBe(box('confirm'))

    act(() => waiting.send(RIDER))
    await pass()
    expect(screen.getByText(WORDS.en.worked)).toBeInTheDocument()
  })
})

describe.each(['en', 'el'] as const)('after the rider is created, in %s (AC-17)', (language) => {
  const words = WORDS[language]

  it('shows who can log in, the email and the typed password, and the line that they are not shown again', async () => {
    await create(language)

    const worked = screen.getByText(words.worked).closest<HTMLElement>('[role="status"]')
    expect(document.activeElement).toBe(present(worked))
    expect(screen.getByText('kostas.rider@example.com')).toBeInTheDocument()
    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
    expect(screen.queryByText('from-the-server')).not.toBeInTheDocument()
    expect(screen.getByText(words.once)).toBeInTheDocument()
    expect(document.querySelector('form')).toBeNull()
  })

  it('copies each with a press and says so', async () => {
    await create(language)
    expect(screen.queryByText(words.copied)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: words.copyEmail }))
    await pass()
    expect(writeText.mock.calls).toEqual([['kostas.rider@example.com']])
    expect(screen.getAllByText(words.copied)).toHaveLength(1)
    // Read out: the word stands in a status line.
    expect(screen.getByText(words.copied)).toHaveAttribute('role', 'status')

    fireEvent.click(screen.getByRole('button', { name: words.copyPassword }))
    await pass()
    expect(writeText.mock.calls).toEqual([['kostas.rider@example.com'], [PASSWORD]])
    expect(screen.getAllByText(words.copied)).toHaveLength(2)
  })

  // The status line of the row whose Copy button has this name.
  const copiedLine = (name: string) =>
    present(within(present(screen.getByRole('button', { name }).closest('dl > div') as HTMLElement | null)).getByRole('status'))

  it('has each Copied line on the page before any press, so its words are heard', async () => {
    await create(language)

    for (const name of [words.copyEmail, words.copyPassword]) {
      const line = copiedLine(name)
      expect(line).toBeEmptyDOMElement()
      // jsdom loads no stylesheet, so a class that hides the empty line is looked for by its name.
      expect(line.className).not.toMatch(/hidden|invisible/)
      expect(line).not.toHaveAttribute('aria-hidden')
    }
  })

  it('a second press empties the line and then says Copied again', async () => {
    await create(language)
    const button = screen.getByRole('button', { name: words.copyPassword })
    fireEvent.click(button)
    await pass()
    expect(copiedLine(words.copyPassword)).toHaveTextContent(words.copied)

    // The browser answers only when the test lets it.
    let answer: () => void = () => undefined
    writeText.mockImplementationOnce(() => new Promise<void>((resolve) => (answer = resolve)))
    fireEvent.click(button)
    expect(copiedLine(words.copyPassword)).toBeEmptyDOMElement()

    act(() => answer())
    await pass()
    expect(copiedLine(words.copyPassword)).toHaveTextContent(words.copied)
  })

  it.each([
    ['refuses', { writeText: () => Promise.reject(new Error('NotAllowedError')) }],
    ['is not there', undefined],
  ])('says to select the text when the clipboard %s', async (_, clipboard) => {
    await create(language)
    setClipboard(clipboard)

    fireEvent.click(screen.getByRole('button', { name: words.copyPassword }))
    await pass()

    expect(screen.getByText(words.copyFailed)).toHaveAttribute('role', 'status')
    expect(screen.queryByText(words.copied)).not.toBeInTheDocument()
    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
  })

  it('Done leads to the list and Open leads to the rider', async () => {
    await create(language)

    expect(screen.getByRole('link', { name: words.done })).toHaveAttribute('href', '/couriers')
    fireEvent.click(screen.getByRole('button', { name: words.open }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/couriers/[courierId]',
      query: { courierId: 'courier-new-99' },
    })
    expect(JSON.stringify(router.push.mock.calls)).not.toContain(PASSWORD)
  })

  it('keeps the password out of the store, the browser storage, the address, labels, titles and toasts', async () => {
    const waiting = held()
    server.answers['couriers.createCourier'] = waiting.answer
    const shown = await showPage(PageWithToasts, language)
    // Every state the store passes through, not only the last one.
    const states: string[] = []
    shown.store.subscribe(() => states.push(JSON.stringify(shown.store.getState())))
    fill({}, language)
    await press(language)
    act(() => waiting.send(RIDER))
    await pass()
    fireEvent.click(screen.getByRole('button', { name: words.copyEmail }))
    fireEvent.click(screen.getByRole('button', { name: words.copyPassword }))
    // Lets the store's saving to the browser and any toast happen.
    await pass(1000)

    expect(states.length).toBeGreaterThan(0)
    expect(states.filter((state) => state.includes(PASSWORD))).toEqual([])
    expect(JSON.stringify(shown.store.getState())).not.toContain(PASSWORD)
    for (const storage of [window.localStorage, window.sessionStorage]) {
      const kept = Object.keys(storage).map((key) => `${key}=${storage.getItem(key)}`)
      expect(kept.join('\n')).not.toContain(PASSWORD)
    }
    expect(window.location.href).not.toContain(PASSWORD)
    expect(window.location.href).not.toContain(encodeURIComponent(PASSWORD))
    expect(JSON.stringify([router.push.mock.calls, router.replace.mock.calls, router.query, window.history.state])).not.toContain(PASSWORD)
    expect(document.cookie).not.toContain(PASSWORD)
    expect(document.title).not.toContain(PASSWORD)
    const attributes = Array.from(document.querySelectorAll('*')).flatMap((element) =>
      Array.from(element.attributes).map((attribute) => attribute.value),
    )
    expect(attributes.filter((value) => value.includes(PASSWORD))).toEqual([])
    // On screen it stands once: in its own line, so no toast or message repeats it.
    expect(document.body.textContent?.split(PASSWORD)).toHaveLength(2)
  })
})

describe('opening the page again (AC-18)', () => {
  // Draws the page again over the same store, as going away and coming back does.
  const again = async (shown: Awaited<ReturnType<typeof showPage>>) => {
    shown.unmount()
    render(
      <Provider store={shown.store as any}>
        <I18nextProvider i18n={shown.i18n}>
          <PageWithToasts />
        </I18nextProvider>
      </Provider>,
    )
    await pass()
  }
  const expectEmpty = () => {
    for (const name of BOXES) expect(box(name)).toHaveValue('')
    expect(wrongBoxes()).toEqual([])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain(PASSWORD)
  }

  it('starts empty after a rider was created', async () => {
    await again(await create())

    expectEmpty()
    expect(screen.queryByText(WORDS.en.worked)).not.toBeInTheDocument()
  })

  it('starts empty after a form left half filled and refused', async () => {
    server.answers['couriers.createCourier'] = fail(400, 'That email is already used.')
    await again(await create())

    expectEmpty()
  })
})
