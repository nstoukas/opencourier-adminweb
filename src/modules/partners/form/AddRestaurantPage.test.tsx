// Spec 0105: the Add a restaurant page (AC-2 to AC-6, AC-13 and AC-14 where they meet Save, AC-15). The real page
// over a real Redux store and the real RTK Query; only the server, the router, the admin frame and the Leaflet map
// are faked. listPages goes first: its fakes must be in place before the page loads.
import { fail, held, pass, resetListPages, router, server, showPage } from '../../../test-utils/listPages'
import React from 'react'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import AddRestaurantRoute from '../../../pages/partners/new'
import PartnersPage from '../../../pages/partners'
import { Toaster } from '../../../admin-web-components'

// What the stub map was last given, and where its next "drag" ends.
const mockPin = { to: { latitude: 39.3628, longitude: 22.9435 } }
// The real map needs Leaflet. This one keeps its id and can take the keyboard, shows what it was told, and has a
// button that does what a drag does: it calls onMove.
jest.mock('./PinPicker', () => ({
  __esModule: true,
  default: (props: any) => (
    <div
      id={props.id}
      tabIndex={-1}
      data-testid="pin-map"
      data-placed={String(props.placed)}
      data-locked={String(props.locked)}
      data-wrong={String(props.wrong)}
    >
      <button type="button" onClick={() => props.onMove(mockPin.to)}>
        stub: move the map
      </button>
    </div>
  ),
}))

type Language = 'en' | 'el'
type Box = 'name' | 'phone' | 'prep' | 'email' | 'password' | 'street' | 'house' | 'city' | 'zip' | 'region'

const WORDS = {
  en: {
    restaurants: 'Restaurants',
    breadcrumb: 'Breadcrumb',
    cancel: 'Cancel',
    title: 'Add a Restaurant',
    add: 'Add Restaurant',
    labels: {
      name: 'Restaurant name',
      phone: 'Phone couriers call',
      prep: 'Usual prep time (minutes)',
      email: 'Sign-in email',
      password: 'Password',
      street: 'Street',
      house: 'House number',
      city: 'City',
      zip: 'Postcode',
      region: 'Region',
    },
    wrong: {
      name: 'Restaurant name is required',
      phone: 'Phone: digits only, optionally starting with +, for example +30 24210 12345',
      prep: 'The usual prep time is a whole number of minutes from 0 to 90.',
      email: 'Give a full email address, like nikou@volos.test',
      password: 'Password must be at least 8 characters long',
      street: 'Street is required when adding a pickup address',
      city: 'City is required when adding a pickup address',
      pin: 'Put the pin on the map: search for the address or move the map.',
    },
    outside: 'This point is outside the area the co-op serves, so its orders would be refused.',
    noneYet: 'Without an address the restaurant cannot send orders. You can add it later.',
    createFailed: 'An error occurred while creating the restaurant.',
    added: 'Nosh as saved can now send orders',
    addedNoAddress: 'Nosh as saved was added. It can send orders once it has a pickup address.',
    copyEmail: 'Copy: Email',
    copyPassword: 'Copy: Password',
    copyAll: 'Copy all',
    both: 'Email: nosh.volos@example.com\nPassword: Zq7!volos-secret',
    copied: 'Copied',
    copyFailed: 'The browser did not copy. Select the text and copy it yourself.',
    once: 'Copy the password now. It is not shown again.',
    done: 'Done',
    open: 'Open Nosh as saved',
  },
  el: {
    restaurants: 'Καταστήματα',
    breadcrumb: 'Διαδρομή',
    cancel: 'Άκυρο',
    title: 'Προσθήκη καταστήματος',
    add: 'Προσθήκη καταστήματος',
    wrong: {
      name: 'Το όνομα του καταστήματος είναι υποχρεωτικό',
      phone: 'Τηλέφωνο: μόνο ψηφία, προαιρετικά με + στην αρχή, π.χ. +30 24210 12345',
      prep: 'Ο συνηθισμένος χρόνος προετοιμασίας είναι ακέραιος αριθμός λεπτών από 0 έως 90.',
      email: 'Γράψτε ολόκληρο το email, π.χ. nikou@volos.test',
      password: 'Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες',
      street: 'Η οδός είναι υποχρεωτική όταν προσθέτετε διεύθυνση παραλαβής',
      city: 'Η πόλη είναι υποχρεωτική όταν προσθέτετε διεύθυνση παραλαβής',
      pin: 'Βάλτε την καρφίτσα: αναζητήστε τη διεύθυνση ή μετακινήστε τον χάρτη.',
    },
    outside: 'Το σημείο είναι έξω από την περιοχή εξυπηρέτησης, οπότε οι παραγγελίες του δεν θα γίνονταν δεκτές.',
    noneYet: 'Χωρίς διεύθυνση το κατάστημα δεν μπορεί να στείλει παραγγελίες. Μπορείτε να την προσθέσετε και αργότερα.',
    createFailed: 'Κάτι πήγε στραβά κατά την προσθήκη του καταστήματος.',
    added: 'Nosh as saved: μπορεί πλέον να στέλνει παραγγελίες',
    addedNoAddress:
      'Nosh as saved: προστέθηκε. Θα μπορεί να στέλνει παραγγελίες όταν οριστεί διεύθυνση παραλαβής.',
    copyEmail: 'Αντιγραφή: Email',
    copyPassword: 'Αντιγραφή: Κωδικός πρόσβασης',
    copyAll: 'Αντιγραφή όλων',
    both: 'Email: nosh.volos@example.com\nΚωδικός πρόσβασης: Zq7!volos-secret',
    copied: 'Αντιγράφηκε',
    copyFailed: 'Ο περιηγητής δεν αντέγραψε. Επιλέξτε το κείμενο και αντιγράψτε το.',
    once: 'Αντιγράψτε τον κωδικό τώρα. Δεν θα εμφανιστεί ξανά.',
    done: 'Τέλος',
    open: 'Άνοιγμα: Nosh as saved',
  },
}

// The boxes' ids on the page. Both languages are found by these, the words are checked beside them.
const ID: Record<Box, string> = {
  name: 'restaurant-name',
  phone: 'restaurant-phone',
  prep: 'restaurant-prep',
  email: 'restaurant-email',
  password: 'restaurant-password',
  street: 'restaurant-street',
  house: 'restaurant-house-number',
  city: 'restaurant-city',
  zip: 'restaurant-zip',
  region: 'restaurant-state',
}

const PASSWORD = 'Zq7!volos-secret'
const GOOD = { name: 'Nosh', email: 'Nosh.Volos@Example.COM', password: PASSWORD }
// What the server answers: another name than the typed one, and a password nobody must read.
const SAVED = { id: 'partner-new-7', name: 'Nosh as saved', password: 'from-the-server' }

// A square around Volos, as the Area settings save it.
const REGION = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [22.88, 39.33],
            [23.02, 39.33],
            [23.02, 39.41],
            [22.88, 39.41],
            [22.88, 39.33],
          ],
        ],
      },
    },
  ],
}
const INSIDE = { latitude: 39.3628, longitude: 22.9435 }
const THESSALONIKI = { latitude: 40.6401, longitude: 22.9444 }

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
  mockPin.to = INSIDE
  // As the server does, the answer carries the address it was given, or null.
  server.answers['partners.createPartner'] = ({ partnerCreateAdminInput }) => ({
    ...SAVED,
    pickupAddress: partnerCreateAdminInput.pickupAddress ?? null,
  })
  server.answers['config.getInstanceConfig'] = () => ({ details: { region: REGION } })
})
afterEach(() => {
  jest.useRealTimers()
})

// The page with the toasts beside it, as _app has them.
function PageWithToasts() {
  return (
    <>
      <AddRestaurantRoute />
      <Toaster />
    </>
  )
}

async function open(language: Language = 'en') {
  const shown = await showPage(PageWithToasts, language)
  // The map is loaded on its own, after the page.
  await pass()
  return shown
}

const box = (name: Box) => document.getElementById(ID[name]) as HTMLInputElement
const type = (name: Box, value: string) => fireEvent.change(box(name), { target: { value } })
const fill = (values: Partial<Record<Box, string>> = {}) =>
  Object.entries({ ...GOOD, ...values }).forEach(([name, value]) => type(name as Box, value as string))
const map = () => screen.getByTestId('pin-map')
function moveMap(to = INSIDE) {
  mockPin.to = to
  fireEvent.click(screen.getByRole('button', { name: 'stub: move the map' }))
}
const addButton = (language: Language = 'en') => screen.getByRole('button', { name: WORDS[language].add })
async function press(language: Language = 'en') {
  fireEvent.click(addButton(language))
  await pass()
}
const sent = () => server.asked('partners.createPartner').map((args) => args[0].partnerCreateAdminInput)
const saidUnder = (name: Box) => {
  const id = box(name).getAttribute('aria-describedby')
  return id ? document.getElementById(id)?.textContent : ''
}
const BOXES = Object.keys(ID) as Box[]
const wrongBoxes = () => BOXES.filter((name) => box(name).getAttribute('aria-invalid') === 'true')
const pinSays = () => document.getElementById('restaurant-pin-problem')?.textContent

describe.each(['en', 'el'] as const)('the page, in %s (AC-2, AC-4)', (language) => {
  const words = WORDS[language]

  it('has the way back to Restaurants, its title, and a Cancel that leads back', async () => {
    await open(language)

    const way = screen.getByRole('navigation', { name: words.breadcrumb })
    expect(within(way).getByRole('link', { name: words.restaurants })).toHaveAttribute('href', '/partners')
    expect(screen.getByRole('heading', { level: 1, name: words.title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: words.cancel })).toHaveAttribute('href', '/partners')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('the save button is never grey, and says every mistake at once under its own box (AC-4)', async () => {
    await open(language)
    expect(addButton(language)).toBeEnabled()
    expect(addButton(language)).toHaveAttribute('aria-disabled', 'false')
    expect(wrongBoxes()).toEqual([])
    type('phone', 'call me')
    type('prep', '91')
    type('house', '7')

    await press(language)

    expect(wrongBoxes()).toEqual(['name', 'phone', 'prep', 'email', 'password', 'street', 'city'])
    for (const name of ['name', 'phone', 'prep', 'email', 'password', 'street', 'city'] as const) {
      expect(saidUnder(name)).toBe(words.wrong[name])
    }
    expect(pinSays()).toBe(words.wrong.pin)
    expect(document.activeElement).toBe(box('name'))
    expect(addButton(language)).toBeEnabled()
    expect(addButton(language)).toHaveAttribute('aria-disabled', 'false')
    expect(sent()).toHaveLength(0)
  })
})

describe('where "Add Restaurant" on the list leads (AC-2)', () => {
  it('is a link to the page, looking like a button', async () => {
    server.answers['partners.getPartners'] = () => ({ data: [], pagination: { totalItems: 0 } })
    await showPage(PartnersPage)

    const link = screen.getByRole('link', { name: WORDS.en.add })
    expect(link).toHaveAttribute('href', '/partners/new')
    expect(link.className).toContain('bg-primary')
  })

  it('opening Add again starts empty', async () => {
    await open()
    fill({ phone: '2421012345', street: 'Ermou' })
    moveMap()
    cleanup()

    await open()

    for (const name of BOXES) expect(box(name)).toHaveValue(name === 'prep' ? '15' : '')
    expect(map()).toHaveAttribute('data-placed', 'false')
  })
})

describe('the two columns (AC-3)', () => {
  it('has name, phone, prep time, email and password on the left, the pickup point on the right, buttons after both', async () => {
    await open()

    const pickup = screen.getByRole('region', { name: 'Pickup point' })
    const columns = pickup.parentElement as HTMLElement
    // jsdom has no layout: the classes are what make one column below 1024 px and two from there.
    expect(columns.className).toContain('grid-cols-1')
    expect(columns.className).toContain('lg:grid-cols-2')
    expect(columns.children).toHaveLength(2)
    const left = columns.children[0] as HTMLElement
    expect(columns.children[1]).toBe(pickup)
    expect(Array.from(left.querySelectorAll('input')).map((input) => input.id)).toEqual(
      (['name', 'phone', 'prep', 'email', 'password'] as Box[]).map((name) => ID[name]),
    )
    for (const name of ['name', 'phone', 'prep', 'email', 'password'] as Box[]) {
      expect(screen.getByLabelText(WORDS.en.labels[name as 'name'])).toBe(box(name))
    }
    expect(columns.contains(addButton())).toBe(false)
    expect(columns.compareDocumentPosition(addButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Decision 344.2: logo and webhook are on Edit only.
    expect(screen.queryByLabelText('Logo URL')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Webhook URL')).not.toBeInTheDocument()
  })
})

describe('the rules of each box (AC-4)', () => {
  it.each([
    ['name', '   '],
    ['phone', 'abc'],
    ['phone', '12'],
    ['phone', '+1234567890123456'],
    ['prep', ''],
    ['prep', '91'],
    ['prep', '-1'],
    ['prep', '1.5'],
    ['prep', 'abc'],
    ['email', 'nosh@volos'],
    ['email', 'nosh volos@example.com'],
    ['email', 'nosh.example.com'],
    ['password', 'seven77'],
  ] as [Box, string][])(
    'a wrong %s (%j) is said under it alone, takes the keyboard, and nothing is sent',
    async (name, value) => {
      await open()
      fill({ [name]: value })
      addButton().focus()

      await press()

      expect(wrongBoxes()).toEqual([name])
      expect(saidUnder(name)).toBe(WORDS.en.wrong[name as 'name'])
      expect(document.activeElement).toBe(box(name))
      expect(sent()).toHaveLength(0)
    },
  )

  it.each(['0', '90'])('a prep time of %s is accepted and sent as a number', async (prep) => {
    await open()
    fill({ prep })
    await press()

    expect(sent()[0].usualPrepMinutes).toBe(Number(prep))
  })

  it('typing in a box takes its message away and leaves the others', async () => {
    await open()
    fill({ name: '', email: 'x', password: 'abc' })
    await press()

    type('name', 'N')
    expect(wrongBoxes()).toEqual(['email', 'password'])
    expect(screen.queryByText(WORDS.en.wrong.name)).not.toBeInTheDocument()

    // Still not right, and nothing is said again until Save is pressed.
    type('password', 'abcd')
    expect(wrongBoxes()).toEqual(['email'])
    await press()
    expect(saidUnder('password')).toBe(WORDS.en.wrong.password)
  })

  it('typing in the street takes away only its own message', async () => {
    await open()
    fill()
    type('house', '7')
    await press()
    expect(wrongBoxes()).toEqual(['street', 'city'])

    type('street', 'E')

    expect(wrongBoxes()).toEqual(['city'])
    expect(pinSays()).toBe(WORDS.en.wrong.pin)
  })
})

describe('the address as a whole (AC-13)', () => {
  it('may be left out: a yellow line says what that means, and the restaurant is added without it', async () => {
    await open()
    expect(screen.getByRole('note')).toHaveTextContent(WORDS.en.noneYet)
    expect(screen.getByRole('note').className).toContain('warning')
    fill()

    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].pickupAddress).toBeUndefined()
  })

  it.each(['street', 'house', 'city', 'zip', 'region'] as Box[])(
    'with only %s filled, the missing parts of street, town and pin are each said',
    async (name) => {
      await open()
      fill({ [name]: 'x1' })
      expect(screen.queryByText(WORDS.en.noneYet)).not.toBeInTheDocument()

      await press()

      expect(wrongBoxes()).toEqual(['street', 'city'].filter((needed) => needed !== name))
      expect(pinSays()).toBe(WORDS.en.wrong.pin)
      expect(sent()).toHaveLength(0)
    },
  )

  it('with only the pin placed, street and town are needed, and the first takes the keyboard', async () => {
    await open()
    fill()
    moveMap()
    expect(screen.queryByText(WORDS.en.noneYet)).not.toBeInTheDocument()

    await press()

    expect(wrongBoxes()).toEqual(['street', 'city'])
    expect(pinSays()).toBe('')
    expect(document.activeElement).toBe(box('street'))
    expect(sent()).toHaveLength(0)
  })

  it('with street and town but no pin, the map takes the keyboard, and moving it takes the message away', async () => {
    await open()
    fill({ street: 'Ermou', city: 'Volos' })

    await press()

    expect(pinSays()).toBe(WORDS.en.wrong.pin)
    expect(map()).toHaveAttribute('data-wrong', 'true')
    expect(document.activeElement).toBe(map())
    expect(sent()).toHaveLength(0)

    moveMap()
    expect(pinSays()).toBe('')
    expect(map()).toHaveAttribute('data-wrong', 'false')
    await press()
    expect(sent()).toHaveLength(1)
  })

  it('a pin taken up again is not called missing until Save is pressed (AC-4)', async () => {
    await open()
    fill({ street: 'Ermou', city: 'Volos' })
    await press()
    moveMap()

    fireEvent.click(screen.getByRole('button', { name: 'Remove the pin' }))

    expect(map()).toHaveAttribute('data-placed', 'false')
    expect(pinSays()).toBe('')
    await press()
    expect(pinSays()).toBe(WORDS.en.wrong.pin)
  })
})

describe('a pin outside the area (AC-14)', () => {
  it.each(['en', 'el'] as const)(
    "the yellow line and the red line are said in the reader's language (%s)",
    async (language) => {
      await open(language)
      expect(screen.getByRole('note')).toHaveTextContent(WORDS[language].noneYet)

      moveMap(THESSALONIKI)

      expect(pinSays()).toBe(WORDS[language].outside)
    },
  )

  it('is said in words with a red frame, stops the save and gives the map the keyboard', async () => {
    await open()
    fill({ street: 'Egnatia', city: 'Thessaloniki' })
    moveMap(THESSALONIKI)

    expect(pinSays()).toBe(WORDS.en.outside)
    expect(document.getElementById('restaurant-pin-problem')?.className).toContain('text-destructive')
    expect(map()).toHaveAttribute('data-wrong', 'true')
    addButton().focus()

    await press()

    expect(document.activeElement).toBe(map())
    expect(wrongBoxes()).toEqual([])
    expect(sent()).toHaveLength(0)

    moveMap(INSIDE)
    expect(pinSays()).toBe('')
    await press()
    expect(sent()).toHaveLength(1)
  })

  it('a wrong box above the map takes the keyboard before it', async () => {
    await open()
    fill({ name: '', street: 'Egnatia', city: 'Thessaloniki' })
    moveMap(THESSALONIKI)

    await press()

    expect(document.activeElement).toBe(box('name'))
  })

  it.each([
    ['no area is drawn', () => ({ details: { region: null } })],
    [
      'the area has a shape the server does not check',
      () => ({ details: { region: { type: 'Point', coordinates: [1, 1] } } }),
    ],
    ['the settings cannot be loaded', fail(500)],
    ['the settings have not answered', () => new Promise(() => {})],
  ])('says nothing and saves when %s', async (_, settings) => {
    server.answers['config.getInstanceConfig'] = settings
    await open()
    fill({ street: 'Egnatia', city: 'Thessaloniki' })
    moveMap(THESSALONIKI)

    expect(pinSays()).toBe('')
    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].pickupAddress).toMatchObject(THESSALONIKI)
  })
})

describe('the request to add (AC-6)', () => {
  it('holds the whole address, with the pin and the full line', async () => {
    await open()
    fill({
      name: 'Souvlaki tou Nikou',
      email: 'nikou@volos.test',
      password: 'securepassword123',
      street: 'Ermou',
      house: '120',
      city: 'Volos',
      region: 'Thessaly',
      zip: '38221',
    })
    moveMap()

    await press()

    expect(sent()).toStrictEqual([
      {
        name: 'Souvlaki tou Nikou',
        email: 'nikou@volos.test',
        password: 'securepassword123',
        phoneNumber: undefined,
        usualPrepMinutes: 15,
        pickupAddress: {
          street: 'Ermou',
          houseNumber: '120',
          city: 'Volos',
          state: 'Thessaly',
          zipCode: '38221',
          countryCode: 'GR',
          latitude: 39.3628,
          longitude: 22.9435,
          formattedAddress: 'Ermou 120, Volos, Thessaly, 38221 GR',
        },
      },
    ])
  })

  it('trims the name and email, keeps the email as typed and the password untouched, and sends the phone compact', async () => {
    await open()
    const password = '  Spaces Kept 1  '
    fill({ name: '  Nosh  ', email: '  Nosh@Example.COM  ', password, phone: '+30 (24210) 12-345', prep: '30' })

    await press()

    expect(sent()).toEqual([
      { name: 'Nosh', email: 'Nosh@Example.COM', password, phoneNumber: '+302421012345', usualPrepMinutes: 30 },
    ])
  })

  it.each([
    ['Ermou 120', '120', 'Ermou 120 120, Volos, GR'],
    ['Parodos 3', '3', 'Parodos 3 3, Volos, GR'],
  ])('sends street %j and number %j as typed, never tidied', async (street, house, line) => {
    await open()
    fill({ street, house, city: 'Volos' })
    moveMap()

    await press()

    expect(sent()[0].pickupAddress).toMatchObject({ street, houseNumber: house, formattedAddress: line })
  })

  it('does not ask with window.confirm', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockImplementation(() => true)
    await open()
    fill()
    await press()

    expect(sent()).toHaveLength(1)
    expect(confirm).not.toHaveBeenCalled()
    confirm.mockRestore()
  })
})

describe('while it saves (AC-5)', () => {
  it('locks every box and the map, shows no Cancel, and a second press sends nothing', async () => {
    const waiting = held()
    server.answers['partners.createPartner'] = waiting.answer
    await open()
    fill({ street: 'Ermou', city: 'Volos' })
    moveMap()
    const remove = () => screen.queryByRole('button', { name: 'Remove the pin' })
    expect(remove()).toBeInTheDocument()
    expect(map()).toHaveAttribute('data-locked', 'false')

    const button = addButton()
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.submit(button.closest('form') as HTMLFormElement)
    await pass()

    expect(sent()).toHaveLength(1)
    expect(button).toBeEnabled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    for (const name of BOXES) expect(box(name)).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Search for an address')).toHaveAttribute('readonly')
    expect(map()).toHaveAttribute('data-locked', 'true')
    expect(remove()).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancel' })).not.toBeInTheDocument()

    act(() => waiting.refuse({ statusCode: 400, message: 'No.' }))
    await pass()

    for (const name of BOXES) expect(box(name)).not.toHaveAttribute('readonly')
    expect(map()).toHaveAttribute('data-locked', 'false')
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument()
    expect(addButton()).toHaveAttribute('aria-disabled', 'false')
  })
})

describe('a refusal or no answer (AC-5)', () => {
  const TAKEN = 'Email already taken'
  const typed = {
    name: 'Nosh',
    phone: '+30 24210 12345',
    prep: '25',
    email: 'nosh@volos.test',
    password: PASSWORD,
    street: 'Ermou',
    house: '120',
    city: 'Volos',
    zip: '38221',
    region: 'Thessaly',
  }

  async function refused(answer = fail(400, TAKEN), language: Language = 'en') {
    server.answers['partners.createPartner'] = answer
    await open(language)
    fill(typed)
    moveMap()
    await press(language)
  }

  it('stands in a red box above the boxes, takes the keyboard, and everything typed stays', async () => {
    await refused()

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(TAKEN)
    expect(alert.className).toContain('destructive')
    expect(document.activeElement).toBe(alert)
    expect(alert.compareDocumentPosition(box('name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const name of BOXES) expect(box(name)).toHaveValue(typed[name])
    expect(map()).toHaveAttribute('data-placed', 'true')
    // Said once, in the box: no toast beside it.
    expect(screen.getAllByText(TAKEN)).toHaveLength(1)
    expect(screen.queryByText(WORDS.en.createFailed)).not.toBeInTheDocument()
  })

  it('takes the keyboard again when the same refusal comes back', async () => {
    await refused()
    box('email').focus()

    await press()

    expect(sent()).toHaveLength(2)
    expect(document.activeElement).toBe(screen.getByRole('alert'))
  })

  it.each(['en', 'el'] as const)('says its own sentence when there was no answer (%s)', async (language) => {
    await refused(() => {
      throw new TypeError('Failed to fetch')
    }, language)

    expect(screen.getByRole('alert')).toHaveTextContent(WORDS[language].createFailed)
    expect(screen.queryByText('Failed to fetch')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByRole('alert'))
    expect(box('password')).toHaveValue(PASSWORD)
  })

  it('goes away when the next try is taken', async () => {
    await refused()
    // What was typed holds an address, so the restaurant is saved with one (row 361).
    server.answers['partners.createPartner'] = () => ({ ...SAVED, pickupAddress: { id: 'loc-7' } })

    await press()

    expect(screen.queryByText(TAKEN)).not.toBeInTheDocument()
    expect(screen.getByText(WORDS.en.added)).toBeInTheDocument()
  })
})

describe.each(['en', 'el'] as const)('after the restaurant is added, in %s (AC-15)', (language) => {
  const words = WORDS[language]

  async function added({ address = true } = {}) {
    const shown = await open(language)
    fill(address ? { street: 'Ermou', house: '120', city: 'Volos' } : {})
    if (address) moveMap()
    await press(language)
    return shown
  }

  it('shows the green line with the keyboard, the login in lower case, the yellow line, Done and Open', async () => {
    await added()

    const line = screen.getByText(words.added).closest('[role="status"]') as HTMLElement
    expect(document.activeElement).toBe(line)
    expect(line.className).toContain('success')
    expect(screen.getByText('nosh.volos@example.com')).toBeInTheDocument()
    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
    expect(screen.queryByText('from-the-server')).not.toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(words.once)
    expect(screen.getByRole('note').className).toContain('warning')
    expect(screen.getByRole('link', { name: words.done })).toHaveAttribute('href', '/partners')
    expect(screen.getByRole('link', { name: words.open })).toHaveAttribute('href', '/partners/partner-new-7')
    expect(document.querySelector('form')).toBeNull()
  })

  // Row 361: without an address it cannot send orders, so the line says it was added and what is missing.
  it('with no address, does not say it can send orders now, and still shows the login', async () => {
    await added({ address: false })

    expect(sent()[0].pickupAddress).toBeUndefined()
    const line = screen.getByText(words.addedNoAddress).closest('[role="status"]') as HTMLElement
    expect(document.activeElement).toBe(line)
    expect(screen.queryByText(words.added)).not.toBeInTheDocument()
    expect(screen.getByText('nosh.volos@example.com')).toBeInTheDocument()
    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
  })

  it('with an address, says nothing is missing', async () => {
    await added()

    expect(sent()[0].pickupAddress).toMatchObject({ street: 'Ermou', city: 'Volos' })
    expect(screen.getByText(words.added)).toBeInTheDocument()
    expect(screen.queryByText(words.addedNoAddress)).not.toBeInTheDocument()
  })

  it('copies the email, the password, and both in one message', async () => {
    await added()

    fireEvent.click(screen.getByRole('button', { name: words.copyEmail }))
    await pass()
    fireEvent.click(screen.getByRole('button', { name: words.copyPassword }))
    await pass()
    expect(screen.getAllByText(words.copied)).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: words.copyAll }))
    await pass()

    expect(writeText.mock.calls).toEqual([['nosh.volos@example.com'], [PASSWORD], [words.both]])
    expect(screen.getAllByText(words.copied)).toHaveLength(3)
  })

  it.each([
    ['refuses', { writeText: () => Promise.reject(new Error('NotAllowedError')) }],
    ['is not there', undefined],
  ])('says to select the text when the clipboard %s', async (_, clipboard) => {
    await added()
    setClipboard(clipboard)

    fireEvent.click(screen.getByRole('button', { name: words.copyAll }))
    await pass()

    expect(screen.getByText(words.copyFailed)).toHaveAttribute('role', 'status')
    expect(screen.queryByText(words.copied)).not.toBeInTheDocument()
    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
  })
})

describe('where the password is (AC-15)', () => {
  it('stays in the page: in no store, storage, address or toast', async () => {
    const { store } = await open()
    fill()

    await press()

    expect(screen.getByText(PASSWORD)).toBeInTheDocument()
    expect(JSON.stringify(store.getState())).not.toContain(PASSWORD)
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(PASSWORD)
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(PASSWORD)
    expect(document.cookie).not.toContain(PASSWORD)
    expect(window.location.href).not.toContain(PASSWORD)
    expect(JSON.stringify([router.push.mock.calls, router.replace.mock.calls])).not.toContain(PASSWORD)
    for (const list of Array.from(document.querySelectorAll('ol'))) expect(list).not.toHaveTextContent(PASSWORD)
  })

  it('falls back to the typed name when the server answers with an empty one', async () => {
    server.answers['partners.createPartner'] = () => ({ ...SAVED, name: '' })
    await open()
    fill({ name: '  Typed Name  ' })

    await press()

    // No address was given, so the line is the one that says so (row 361).
    expect(screen.getByText('Typed Name was added. It can send orders once it has a pickup address.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Typed Name' })).toBeInTheDocument()
  })
})
