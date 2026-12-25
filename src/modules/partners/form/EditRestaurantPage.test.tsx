// Spec 0105 (AC-2, AC-3, AC-5, AC-6, AC-7, AC-14, AC-16): the Edit page of a restaurant. The real route, the real
// restaurant page it goes back to, a real Redux store and the real RTK Query; only the server, the router, the admin
// frame and the pin map are faked (the map has its own tests). Takes over what still applies from the tests of the
// deleted PartnerFormDialog.
// listPages goes first: its fakes must be in place before the page loads.
import { fail, held, pass, resetListPages, router, server, showPage } from '../../../test-utils/listPages'
import React, { useState } from 'react'
import { act, fireEvent, screen, within } from '@testing-library/react'
import EditRestaurantRoute from '../../../pages/partners/[partnerId]/edit'
import { RestaurantDetails } from '../RestaurantDetails'
import { Toaster, toast } from '../../../admin-web-components'

// What the stand in map was told last, and where its "move" button moves the pin.
const mockPin = { to: { latitude: 39.37, longitude: 22.95 } }

jest.mock('./PinPicker', () => ({
  __esModule: true,
  default: function PinStub(props: any) {
    return (
      <div
        id={props.id}
        tabIndex={-1}
        data-testid="pin"
        data-lat={props.center.latitude}
        data-lng={props.center.longitude}
        data-placed={String(props.placed)}
        data-wrong={String(props.wrong)}
        data-locked={String(props.locked)}
        aria-describedby={props.describedBy}
      >
        <button type="button" onClick={() => props.onMove({ ...mockPin.to })}>
          move the map
        </button>
      </div>
    )
  },
}))
// The pin map of this page is the stub above; the small map of the restaurant's page is nothing.
jest.mock('next/dynamic', () => () => (props: any) => {
  if (!('center' in props)) return <div />
  const PinStub = require('./PinPicker').default
  return <PinStub {...props} />
})

// Fails with words when something that must be there is not.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('not there')
  return value
}

const ADDRESS = {
  id: 'loc1',
  street: 'Ermou',
  houseNumber: '120',
  city: 'Volos',
  state: 'Thessaly',
  zipCode: '38221',
  countryCode: 'GR',
  latitude: 39.3628,
  longitude: 22.9435,
  formattedAddress: 'Ermou 120, Volos, Thessaly, 38221 GR',
}
// The address as the request carries it when nothing in it was changed.
const SENT_ADDRESS = {
  street: 'Ermou',
  houseNumber: '120',
  city: 'Volos',
  state: 'Thessaly',
  zipCode: '38221',
  countryCode: 'GR',
  latitude: 39.3628,
  longitude: 22.9435,
  formattedAddress: 'Ermou 120, Volos, Thessaly, 38221 GR',
}
const restaurant = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  name: 'Souvlaki tou Nikou',
  phoneNumber: '+302421012345',
  logo: 'https://example.com/logo.png',
  webhookUrl: 'https://example.com/webhook',
  usualPrepMinutes: 25,
  userId: 'u1',
  email: 'nikou@volos.test',
  apiKeyCreatedAt: null,
  pickupAddress: ADDRESS,
  createdAt: new Date('2026-03-15T10:00:00Z'),
  updatedAt: new Date('2026-03-15T10:00:00Z'),
  ...over,
})
const OTHER = restaurant({ id: 'p2', name: 'Pita Volos', phoneNumber: '+302421099999', logo: null })

const SQUARE = {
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
}
const AREA = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: SQUARE }] }
const INSIDE = { latitude: 39.37, longitude: 22.95 }
const OUTSIDE = { latitude: 39.64, longitude: 22.42 }

let stored: Record<string, any>
const writeText = jest.fn((_: string) => Promise.resolve())

beforeEach(() => {
  resetListPages()
  toast({ title: '' }).dismiss()
  window.localStorage.clear()
  writeText.mockReset()
  writeText.mockImplementation(() => Promise.resolve())
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  mockPin.to = { ...INSIDE }
  stored = { p1: restaurant(), p2: OTHER }
  server.answers['partners.getPartner'] = ({ id }: { id: string }) => {
    if (!stored[id]) throw { statusCode: 404 }
    return { ...stored[id] }
  }
  server.answers['partners.updatePartner'] = ({ id }: { id: string }) => ({ ...stored[id] })
  server.answers['config.getInstanceConfig'] = () => ({ details: { region: AREA } })
})
afterEach(() => {
  jest.useRealTimers()
})

// The Edit route, and after a push to a restaurant, its real page, as the browser would show it.
function Site() {
  const [at, setAt] = useState('edit')
  router.push.mockImplementation((...args: unknown[]) => {
    setAt(String(args[0]))
    // As Next's: resolves once the new page is drawn. React draws when the running `act` ends, so the answer waits
    // for a later step of the fake clock (`press` takes two).
    return new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 50))
  })
  return (
    <>
      {at === 'edit' ? <EditRestaurantRoute /> : <RestaurantDetails partnerId={at.replace('/partners/', '')} />}
      <Toaster />
    </>
  )
}

async function open(language: 'en' | 'el' = 'en', id = 'p1') {
  router.query = { partnerId: id }
  const shown = await showPage(Site, language)
  await pass()
  return shown
}
// The same page, at another restaurant's address.
async function goTo(id: string) {
  await act(async () => {
    await router.replace({ query: { partnerId: id } })
  })
  await pass()
}

const box = (label: string) => screen.getByLabelText(label, { selector: 'input' }) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } })
async function press(name = 'Save Changes') {
  fireEvent.click(screen.getByRole('button', { name }))
  await pass()
  await pass(100)
}
const sent = () => server.asked('partners.updatePartner').map((args) => args[0])
const pin = () => screen.getByTestId('pin')
async function movePin(to: { latitude: number; longitude: number }) {
  mockPin.to = to
  fireEvent.click(screen.getByRole('button', { name: 'move the map' }))
  await pass()
}
const saidUnder = (label: string) => {
  const id = box(label).getAttribute('aria-describedby')
  return id ? present(document.getElementById(id)).textContent : null
}
const toasted = () => screen.queryByText('Restaurant updated successfully')
// Back on the restaurant's page, with the keyboard's place on "Edit details".
function expectBackOnEditDetails(name = 'Edit Details') {
  expect(router.push).toHaveBeenCalledTimes(1)
  expect(router.push).toHaveBeenCalledWith('/partners/p1')
  expect(screen.getByRole('link', { name })).toHaveFocus()
}

describe('the page (AC-2, AC-3)', () => {
  it('AC-2: is a page with the title, the way back to the restaurant, and Cancel as a link to it', async () => {
    await open()

    expect(screen.getByRole('heading', { level: 1, name: 'Edit Details' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Souvlaki tou Nikou' })).toHaveAttribute('href', '/partners/p1')
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/partners/p1')
    expect(server.asked('partners.getPartner')[0]).toEqual([{ id: 'p1' }])
  })

  it('AC-3: two columns from 1024 px, logo and webhook but no email or password, the buttons after both', async () => {
    await open()

    expect(box('Restaurant name')).toHaveValue('Souvlaki tou Nikou')
    expect(box('Phone couriers call')).toHaveValue('+302421012345')
    expect(box('Usual prep time (minutes)')).toHaveValue('25')
    expect(box('Logo URL')).toHaveValue('https://example.com/logo.png')
    expect(box('Webhook URL')).toHaveValue('https://example.com/webhook')
    expect(box('Street')).toHaveValue('Ermou')
    expect(screen.queryByLabelText('Sign-in email')).toBeNull()
    expect(screen.queryByLabelText('Password')).toBeNull()

    const right = screen.getByRole('region', { name: 'Pickup point' })
    const columns = present(right.parentElement)
    expect(columns).toHaveClass('grid-cols-1', 'lg:grid-cols-2')
    expect(columns.children).toHaveLength(2)
    expect(columns.firstElementChild).toContainElement(box('Restaurant name'))
    expect(columns.firstElementChild).toContainElement(box('Webhook URL'))
    for (const button of [
      screen.getByRole('button', { name: 'Save Changes' }),
      screen.getByRole('link', { name: 'Cancel' }),
    ]) {
      expect(columns.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(columns).not.toContainElement(button)
    }
    // The stored point, on the map and in words.
    expect(pin()).toHaveAttribute('data-lat', '39.3628')
    expect(pin()).toHaveAttribute('data-lng', '22.9435')
    expect(pin()).toHaveAttribute('data-placed', 'true')
    expect(screen.getByText('The pin is at 39.3628, 22.9435. Move the map to change it.')).toBeInTheDocument()
  })
})

describe('what is sent (AC-6)', () => {
  it.each([
    ['name', 'Restaurant name', '  Nikos  ', { name: 'Nikos' }],
    ['phone, saved without spaces', 'Phone couriers call', '+30 24210 99999', { phoneNumber: '+302421099999' }],
    ['emptied phone', 'Phone couriers call', '', { phoneNumber: null }],
    ['usual prep time, as a number', 'Usual prep time (minutes)', '40', { usualPrepMinutes: 40 }],
    ['logo address', 'Logo URL', 'https://example.com/new.png', { logo: 'https://example.com/new.png' }],
    ['emptied logo address', 'Logo URL', '', { logo: null }],
    ['webhook address', 'Webhook URL', 'https://example.com/new-hook', { webhookUrl: 'https://example.com/new-hook' }],
    ['emptied webhook address', 'Webhook URL', '', { webhookUrl: null }],
  ])('only the changed %s', async (_what, label, value, data) => {
    await open()
    type(label, value)
    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].id).toBe('p1')
    // toEqual would let an extra key with `undefined` through, so the keys are named too.
    expect(Object.keys(sent()[0].partnerUpdateAdminInput)).toEqual(Object.keys(data))
    expect(sent()[0].partnerUpdateAdminInput).toEqual(data)
  })

  it.each([
    ['street', 'Street', 'Dimitriados', { street: 'Dimitriados' }, 'Dimitriados 120, Volos, Thessaly, 38221 GR'],
    ['house number', 'House number', '7', { houseNumber: '7' }, 'Ermou 7, Volos, Thessaly, 38221 GR'],
    ['town', 'City', 'Nea Ionia', { city: 'Nea Ionia' }, 'Ermou 120, Nea Ionia, Thessaly, 38221 GR'],
    ['region', 'Region', 'Magnesia', { state: 'Magnesia' }, 'Ermou 120, Volos, Magnesia, 38221 GR'],
    ['postcode', 'Postcode', '38333', { zipCode: '38333' }, 'Ermou 120, Volos, Thessaly, 38333 GR'],
  ])('the whole address when only the %s changed', async (_what, label, value, changed, line) => {
    await open()
    type(label, value)
    await press()

    expect(sent()).toEqual([
      { id: 'p1', partnerUpdateAdminInput: { pickupAddress: { ...SENT_ADDRESS, ...changed, formattedAddress: line } } },
    ])
  })

  it('the whole address when only the pin was moved', async () => {
    await open()
    await movePin(INSIDE)
    await press()

    expect(sent()).toEqual([{ id: 'p1', partnerUpdateAdminInput: { pickupAddress: { ...SENT_ADDRESS, ...INSIDE } } }])
  })

  it('a first address for a restaurant with none, with Greece as its country, and several changes together', async () => {
    stored.p1 = restaurant({ pickupAddress: null })
    await open()
    expect(pin()).toHaveAttribute('data-placed', 'false')
    type('Restaurant name', 'Nikos')
    type('Street', 'Ermou')
    type('City', 'Volos')
    await movePin(INSIDE)
    await press()

    expect(sent()).toEqual([
      {
        id: 'p1',
        partnerUpdateAdminInput: {
          name: 'Nikos',
          pickupAddress: {
            street: 'Ermou',
            city: 'Volos',
            countryCode: 'GR',
            ...INSIDE,
            formattedAddress: 'Ermou, Volos, GR',
          },
        },
      },
    ])
  })

  it('a restaurant with no address can have its name changed with no address sent', async () => {
    stored.p1 = restaurant({ pickupAddress: null })
    await open()
    type('Restaurant name', 'Nikos')
    await press()

    expect(sent()).toEqual([{ id: 'p1', partnerUpdateAdminInput: { name: 'Nikos' } }])
  })

  it('a changed save goes back to the restaurant with a message and the keyboard on "Edit details"', async () => {
    await open()
    type('Restaurant name', 'Nikos')
    await press()

    expect(toasted()).toBeInTheDocument()
    expectBackOnEditDetails()
  })

  it.each([
    ['nothing was touched', () => undefined],
    [
      'something was changed and put back',
      () => {
        type('Restaurant name', 'Nikos')
        type('Restaurant name', 'Souvlaki tou Nikou')
        type('Street', 'Iasonos')
        type('Street', 'Ermou')
      },
    ],
  ])('when %s, sends nothing and goes back with no message', async (_when, act_) => {
    await open()
    act_()
    await press()

    expect(sent()).toEqual([])
    expect(toasted()).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expectBackOnEditDetails()
  })

  it('a saved pin with many decimals is not "changed" by opening and saving', async () => {
    stored.p1 = restaurant({ pickupAddress: { ...ADDRESS, latitude: 39.36281234567, longitude: 22.94351234567 } })
    await open()
    await press()

    expect(sent()).toEqual([])
  })

  it.each([
    ['Restaurant name', '   ', 'Restaurant name is required'],
    ['Phone couriers call', 'call me', 'Phone: digits only, optionally starting with +, for example +30 24210 12345'],
    ['Usual prep time (minutes)', '', 'The usual prep time is a whole number of minutes from 0 to 90.'],
    ['Usual prep time (minutes)', '91', 'The usual prep time is a whole number of minutes from 0 to 90.'],
    ['Usual prep time (minutes)', '1.5', 'The usual prep time is a whole number of minutes from 0 to 90.'],
    ['Street', '', 'Street is required when adding a pickup address'],
    ['City', '', 'City is required when adding a pickup address'],
  ])('a wrong %s (%j) is said under its box, takes the keyboard and sends nothing', async (label, value, words) => {
    await open()
    type(label, value)
    await press()

    expect(saidUnder(label)).toBe(words)
    expect(box(label)).toHaveFocus()
    expect(sent()).toEqual([])
    expect(router.push).not.toHaveBeenCalled()
  })

  it('a stored repeat of the house number is pointed out and left out of an unrelated save (row 282)', async () => {
    stored.p1 = restaurant({ pickupAddress: { ...ADDRESS, street: 'Ermou 120' } })
    await open()

    expect(screen.getByTestId('pickup-full-address').textContent).toBe('Ermou 120 120, Volos, Thessaly, 38221 GR')
    expect(screen.getByRole('note').textContent).toBe(
      'The street already ends in 120, so the number shows twice. Keep it if it is part of the street name.',
    )
    type('Phone couriers call', '+302421099999')
    await press()

    expect(sent()).toEqual([{ id: 'p1', partnerUpdateAdminInput: { phoneNumber: '+302421099999' } }])
  })
})

describe('while it saves, and after a refusal (AC-5)', () => {
  it('locks the boxes and the map, hides Cancel, and a second press sends nothing', async () => {
    const answer = held()
    server.answers['partners.updatePartner'] = answer.answer
    await open()
    type('Restaurant name', 'Nikos')
    await press()

    for (const label of [
      'Restaurant name',
      'Phone couriers call',
      'Usual prep time (minutes)',
      'Logo URL',
      'Webhook URL',
      'Street',
      'House number',
      'City',
      'Region',
      'Postcode',
      'Search for an address',
    ]) {
      expect(box(label)).toHaveAttribute('readonly')
    }
    expect(pin()).toHaveAttribute('data-locked', 'true')
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull()
    const save = screen.getByRole('button', { name: /Save Changes/ })
    expect(save).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(save)
    fireEvent.submit(present(save.closest('form')))
    await pass()
    expect(sent()).toHaveLength(1)

    act(() => answer.send(restaurant({ name: 'Nikos' })))
    await pass()
    await pass(100)
    expectBackOnEditDetails()
  })

  it.each([
    ['en', 'Restaurant name', 'Save Changes', 'On this instance a webhook address must start with https://.'],
    ['el', 'Όνομα καταστήματος', 'Αποθήκευση αλλαγών', null],
  ] as const)(
    '%s: a refusal stands in a red box over the boxes, takes the keyboard, and the typing stays',
    async (language, label, saveName, sentence) => {
      server.answers['partners.updatePartner'] = () => {
        throw { statusCode: 422, code: 'WEBHOOK_ADDRESS_NOT_HTTPS', message: 'raw server text' }
      }
      const { i18n } = await open(language)
      type(label, 'Nikos')
      await press(saveName)

      const red = screen.getByRole('alert')
      expect(red).toHaveTextContent(sentence ?? i18n.t('server.error.WEBHOOK_ADDRESS_NOT_HTTPS'))
      expect(red).not.toHaveTextContent('raw server text')
      expect(red).toHaveFocus()
      expect(red.compareDocumentPosition(box(label)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(box(label)).toHaveValue('Nikos')
      expect(box(label)).not.toHaveAttribute('readonly')
      expect(pin()).toHaveAttribute('data-locked', 'false')
      expect(screen.getByRole('link', { name: language === 'en' ? 'Cancel' : 'Άκυρο' })).toBeInTheDocument()
      expect(router.push).not.toHaveBeenCalled()
    },
  )

  // Row 412: an address inside the server's own network is refused, and the page says so in the reader's language.
  it.each([
    ['en', 'Restaurant name', 'Save Changes', "This webhook address is not on the public internet, so it can't be used."],
    [
      'el',
      'Όνομα καταστήματος',
      'Αποθήκευση αλλαγών',
      'Αυτή η διεύθυνση webhook δεν είναι δημόσια στο διαδίκτυο και δεν μπορεί να χρησιμοποιηθεί.',
    ],
  ] as const)('%s: a webhook address that is not public is refused in plain words', async (language, label, saveName, sentence) => {
    server.answers['partners.updatePartner'] = () => {
      throw { statusCode: 422, code: 'WEBHOOK_ADDRESS_NOT_PUBLIC', message: 'raw server text' }
    }
    await open(language)
    type(label, 'Nikos')
    await press(saveName)

    expect(screen.getByRole('alert')).toHaveTextContent(sentence)
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw server text')
    expect(box(label)).toHaveValue('Nikos')
    expect(router.push).not.toHaveBeenCalled()
  })

  it.each([
    ['en', 'Restaurant name', 'Save Changes', 'An error occurred while updating the restaurant.'],
    ['el', 'Όνομα καταστήματος', 'Αποθήκευση αλλαγών', 'Κάτι πήγε στραβά κατά την ενημέρωση του καταστήματος.'],
  ] as const)('%s: no answer is said in the same box, and a second try works', async (language, label, save, words) => {
    server.answers['partners.updatePartner'] = fail(500)
    await open(language)
    type(label, 'Nikos')
    await press(save)

    expect(screen.getByRole('alert')).toHaveTextContent(words)
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(box(label)).toHaveValue('Nikos')

    server.answers['partners.updatePartner'] = () => restaurant({ name: 'Nikos' })
    await press(save)
    expect(sent()).toHaveLength(2)
    expect(sent()[1].partnerUpdateAdminInput).toEqual({ name: 'Nikos' })
    expect(router.push).toHaveBeenCalledWith('/partners/p1')
  })
})

describe('a refresh, an erased or a missing restaurant, and another restaurant (AC-7)', () => {
  const changedElsewhere = () =>
    restaurant({ name: 'Renamed elsewhere', phoneNumber: '+302421055555', logo: 'https://example.com/other.png' })

  it('never overwrites what was typed, and what counts as changed stays what it was at opening', async () => {
    const shown = await open()
    type('Restaurant name', 'Nikos')
    stored.p1 = changedElsewhere()
    await shown.askAgain()
    expect(server.asked('partners.getPartner')).toHaveLength(2)

    expect(box('Restaurant name')).toHaveValue('Nikos')
    expect(box('Phone couriers call')).toHaveValue('+302421012345')
    await press()

    // The phone and logo another admin changed are not sent back over theirs.
    expect(sent()).toEqual([{ id: 'p1', partnerUpdateAdminInput: { name: 'Nikos' } }])
  })

  it('with nothing typed, a change made elsewhere is not undone by Save', async () => {
    const shown = await open()
    stored.p1 = changedElsewhere()
    await shown.askAgain()
    await press()

    expect(sent()).toEqual([])
  })

  it('a refresh that fails leaves the form and the typing', async () => {
    const shown = await open()
    type('Restaurant name', 'Nikos')
    server.answers['partners.getPartner'] = fail(500)
    await shown.askAgain()

    expect(box('Restaurant name')).toHaveValue('Nikos')
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument()
  })

  it.each([
    ['en', "This restaurant's details were erased. They cannot be changed.", 'Save Changes'],
    ['el', 'Τα στοιχεία αυτού του καταστήματος έχουν διαγραφεί. Δεν αλλάζουν πια.', 'Αποθήκευση αλλαγών'],
  ] as const)('%s: an erased restaurant has only the sentence, no form', async (language, sentence, save) => {
    stored.p1 = restaurant({ personalErasedAt: new Date('2026-12-10T02:40:00Z') })
    await open(language)

    expect(screen.getByText(sentence)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: save })).toBeNull()
    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryByTestId('pin')).toBeNull()
  })

  it.each([
    ['en', 'There is no such restaurant.', 'Try again'],
    ['el', 'Δεν υπάρχει τέτοιο κατάστημα.', 'Δοκιμάστε ξανά'],
  ] as const)('%s: an id that names no restaurant says not found', async (language, words, again) => {
    await open(language, 'nobody')

    expect(screen.getByRole('alert')).toHaveTextContent(words)
    expect(screen.queryByRole('button', { name: again })).toBeNull()
    expect(screen.queryAllByRole('textbox')).toEqual([])
  })

  it.each([
    ['en', 'Could not load the restaurant.', 'Try again', 'Restaurant name'],
    ['el', 'Το κατάστημα δεν φορτώθηκε.', 'Δοκιμάστε ξανά', 'Όνομα καταστήματος'],
  ] as const)(
    '%s: any other failed load has Try again, which brings the form',
    async (language, words, again, name) => {
      const good = present(server.answers['partners.getPartner'])
      server.answers['partners.getPartner'] = fail(500)
      await open(language)

      expect(screen.getByRole('alert')).toHaveTextContent(words)
      expect(screen.queryAllByRole('textbox')).toEqual([])
      server.answers['partners.getPartner'] = good
      await press(again)

      expect(box(name)).toHaveValue('Souvlaki tou Nikou')
      expect(screen.queryByRole('alert')).toBeNull()
    },
  )

  it.each([
    ['not read before', false],
    ['already read, so it shows at once', true],
  ])("going to another restaurant's page (%s) starts with its values, and saves to it", async (_how, readBefore) => {
    await open('en', readBefore ? 'p2' : 'p1')
    if (readBefore) await goTo('p1')
    type('Restaurant name', 'Typed for the first')
    type('Street', 'Typed street')
    await goTo('p2')

    expect(box('Restaurant name')).toHaveValue('Pita Volos')
    expect(box('Phone couriers call')).toHaveValue('+302421099999')
    expect(box('Street')).toHaveValue('Ermou')
    await press()
    expect(sent()).toEqual([])
    expect(router.push).toHaveBeenCalledWith('/partners/p2')
  })
})

describe('while the next restaurant loads', () => {
  it("never shows the one before it in the next one's page", async () => {
    await open()
    const answer = held()
    server.answers['partners.getPartner'] = answer.answer
    await goTo('p2')

    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryByRole('button', { name: 'Save Changes' })).toBeNull()
    expect(screen.queryByText('Souvlaki tou Nikou')).toBeNull()

    act(() => answer.send(OTHER))
    await pass()
    expect(box('Restaurant name')).toHaveValue('Pita Volos')
  })
})

describe('a pin outside the area the co-op serves (AC-14)', () => {
  const OUTSIDE_WORDS = {
    en: 'This point is outside the area the co-op serves, so its orders would be refused.',
    el: 'Το σημείο είναι έξω από την περιοχή εξυπηρέτησης, οπότε οι παραγγελίες του δεν θα γίνονταν δεκτές.',
  }
  const outsideSaid = () => screen.queryByText(OUTSIDE_WORDS.en)
  const storedOutside = () => restaurant({ pickupAddress: { ...ADDRESS, ...OUTSIDE } })

  it.each(['en', 'el'] as const)('%s: is said under the map in words, with a red frame', async (language) => {
    stored.p1 = storedOutside()
    await open(language)

    const words = screen.getByText(OUTSIDE_WORDS[language])
    expect(words).toHaveAttribute('role', 'status')
    expect(pin().compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(pin()).toHaveAttribute('data-wrong', 'true')
    expect(pin().getAttribute('aria-describedby')?.split(' ')).toContain(words.id)
  })

  it('does not stop a phone change when the pin was not moved', async () => {
    stored.p1 = storedOutside()
    await open()
    type('Phone couriers call', '+302421099999')
    await press()

    expect(sent()).toEqual([{ id: 'p1', partnerUpdateAdminInput: { phoneNumber: '+302421099999' } }])
    expect(router.push).toHaveBeenCalledWith('/partners/p1')
  })

  it('does not stop a change of the address words when the pin was not moved', async () => {
    stored.p1 = storedOutside()
    await open()
    type('Street', 'Iasonos')
    await press()

    expect(sent()).toHaveLength(1)
    expect(sent()[0].partnerUpdateAdminInput.pickupAddress).toMatchObject({ street: 'Iasonos', ...OUTSIDE })
  })

  it.each([
    ['moved out from inside', () => restaurant()],
    ['moved from one outside point to another', storedOutside],
    ['new', () => restaurant({ pickupAddress: null })],
  ])('stops the save when the pin is %s, and the map takes the keyboard', async (_how, make) => {
    stored.p1 = make()
    await open()
    if (!stored.p1.pickupAddress) {
      type('Street', 'Ermou')
      type('City', 'Volos')
    }
    await movePin({ latitude: 39.7, longitude: 22.4 })
    await press()

    expect(outsideSaid()).toBeInTheDocument()
    expect(pin()).toHaveFocus()
    expect(sent()).toEqual([])
    expect(router.push).not.toHaveBeenCalled()
  })

  it('a pin moved back inside saves, and the message goes', async () => {
    await open()
    await movePin(OUTSIDE)
    await press()
    expect(sent()).toEqual([])

    await movePin(INSIDE)
    expect(outsideSaid()).toBeNull()
    expect(pin()).toHaveAttribute('data-wrong', 'false')
    await press()
    expect(sent()).toHaveLength(1)
  })

  it('a chosen place outside the area stops the save too', async () => {
    server.answers['addressSearch.search'] = () => [
      {
        place_id: 1,
        display_name: 'Kyprou, Larisa',
        lat: String(OUTSIDE.latitude),
        lon: String(OUTSIDE.longitude),
        address: { road: 'Kyprou', house_number: '1', city: 'Larisa', postcode: '41222', country_code: 'gr' },
      },
    ]
    await open()
    type('Search for an address', 'Kyprou 1 Larisa')
    await press('Search')
    fireEvent.click(screen.getByRole('button', { name: /Kyprou 1/ }))
    await pass()
    await press()

    expect(outsideSaid()).toBeInTheDocument()
    expect(sent()).toEqual([])
  })

  const POINT = { type: 'Point', coordinates: [22.94, 39.36] }
  it.each([
    ['a Feature', { type: 'Feature', properties: {}, geometry: SQUARE }],
    ['a bare polygon', SQUARE],
    ['a multipolygon', { type: 'MultiPolygon', coordinates: [SQUARE.coordinates] }],
  ])('holds for an area saved as %s', async (_shape, region) => {
    server.answers['config.getInstanceConfig'] = () => ({ details: { region } })
    await open()
    expect(outsideSaid()).toBeNull()
    await movePin(OUTSIDE)
    expect(outsideSaid()).toBeInTheDocument()
  })

  it.each([
    ['no area is drawn', () => ({ details: {} })],
    ['the drawing is empty', () => ({ details: { region: { type: 'FeatureCollection', features: [] } } })],
    ['its shape is one the server does not check', () => ({ details: { region: POINT } })],
    [
      'the settings could not be loaded',
      () => {
        throw { statusCode: 500 }
      },
    ],
  ])('says nothing and stops nothing when %s', async (_when, answer) => {
    server.answers['config.getInstanceConfig'] = answer
    await open()
    await movePin(OUTSIDE)
    expect(outsideSaid()).toBeNull()
    expect(pin()).toHaveAttribute('data-wrong', 'false')
    await press()
    expect(sent()).toHaveLength(1)
  })

  it('says nothing while the settings have not arrived', async () => {
    delete server.answers['config.getInstanceConfig']
    await open()
    await movePin(OUTSIDE)

    expect(outsideSaid()).toBeNull()
    await press()
    expect(sent()).toHaveLength(1)
  })
})

describe('a webhook secret made by the save (AC-16)', () => {
  const SECRET = 'whsec_made_by_an_address_save'
  const WORDS = {
    en: {
      webhook: 'Webhook URL',
      save: 'Save Changes',
      title: 'New signing secret',
      forName: 'For Souvlaki tou Nikou.',
      warning: /This secret will not be shown again/,
      copy: 'Copy',
      done: 'Done',
      failed: 'Could not copy. Select the text instead.',
      edit: 'Edit Details',
    },
    el: {
      webhook: 'URL webhook',
      save: 'Αποθήκευση αλλαγών',
      title: 'Νέο μυστικό υπογραφής',
      forName: 'Για το Souvlaki tou Nikou.',
      warning: /Αυτό το μυστικό δεν θα ξαναφανεί/,
      copy: 'Αντιγραφή',
      done: 'Τέλος',
      failed: 'Η αντιγραφή απέτυχε. Επιλέξτε το κείμενο με το χέρι.',
      edit: 'Επεξεργασία στοιχείων',
    },
  }

  beforeEach(() => {
    server.answers['partners.updatePartner'] = () => {
      stored.p1 = restaurant({ webhookUrl: 'https://nikou.example/hook', webhookSigning: 'SIGNED' })
      return { ...stored.p1, newWebhookSecret: SECRET }
    }
  })

  async function reachSecret(language: 'en' | 'el' = 'en') {
    const shown = await open(language)
    type(WORDS[language].webhook, 'https://nikou.example/hook')
    await press(WORDS[language].save)
    return shown
  }
  const secretBox = () => screen.queryByDisplayValue(SECRET)

  it.each(['en', 'el'] as const)('%s: is shown once, in place of the form, with Copy and Done', async (language) => {
    const words = WORDS[language]
    await reachSecret(language)

    expect(sent()).toEqual([{ id: 'p1', partnerUpdateAdminInput: { webhookUrl: 'https://nikou.example/hook' } }])
    expect(screen.getByText(words.forName)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: words.title })).toHaveValue(SECRET)
    expect(screen.getByRole('textbox', { name: words.title })).toHaveFocus()
    expect(screen.getByText(words.warning)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: words.save })).toBeNull()
    expect(router.push).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: words.copy }))
    await pass()
    expect(writeText).toHaveBeenCalledWith(SECRET)

    await press(words.done)
    expect(secretBox()).toBeNull()
    expectBackOnEditDetails(words.edit)
  })

  it.each(['en', 'el'] as const)('%s: says to select the text when the browser does not copy', async (language) => {
    writeText.mockImplementation(() => Promise.reject(new Error('NotAllowedError')))
    await reachSecret(language)

    fireEvent.click(screen.getByRole('button', { name: WORDS[language].copy }))
    await pass()

    expect(screen.getByText(WORDS[language].failed)).toBeInTheDocument()
    expect(secretBox()).toBeInTheDocument()
  })

  it('is dropped from the Redux store, and stays on screen through later refreshes', async () => {
    const shown = await reachSecret()

    expect(secretBox()).toBeInTheDocument()
    expect(JSON.stringify(shown.store.getState())).not.toContain(SECRET)
    await shown.askAgain()
    await shown.askAgain()
    expect(secretBox()).toBeInTheDocument()
    expect(JSON.stringify(shown.store.getState())).not.toContain(SECRET)
  })

  it('a save that made no secret leaves nothing of the request in the store either', async () => {
    server.answers['partners.updatePartner'] = () => restaurant({ name: 'Nikos' })
    const shown = await open()
    type('Restaurant name', 'Nikos')
    await press()

    expect(screen.queryByRole('textbox', { name: 'New signing secret' })).toBeNull()
    expect(Object.keys((shown.store.getState() as any).api.mutations)).toEqual([])
  })
})

describe('an answer that comes after the page was left (AC-16, 344.7)', () => {
  it('does not pull the admin back, nor take the keyboard’s place', async () => {
    const answer = held()
    server.answers['partners.updatePartner'] = answer.answer
    await open()
    type('Restaurant name', 'Nikos')
    await press()
    expect(sent()).toHaveLength(1)

    // The admin goes to the restaurant's page themselves and stands somewhere on it.
    act(() => {
      void router.push('/partners/p1')
    })
    await pass(100)
    const elsewhere = screen.getByRole('link', { name: 'Restaurants' })
    act(() => elsewhere.focus())
    router.push.mockClear()

    act(() => answer.send(restaurant({ name: 'Nikos' })))
    await pass()
    await pass(100)

    expect(toasted()).toBeInTheDocument()
    expect(router.push).not.toHaveBeenCalled()
    expect(elsewhere).toHaveFocus()
  })
})

// On Edit only what was changed is checked and sent.
describe('stored values the rules refuse today (AC-4, AC-6)', () => {
  const old = () => restaurant({ phoneNumber: '123/456', pickupAddress: { ...ADDRESS, city: '' } })

  it('do not stop a change of the preparation time, and are not sent', async () => {
    stored.p1 = old()
    await open()
    type('Usual prep time (minutes)', '30')
    await press()

    expect(sent().map((args) => args.partnerUpdateAdminInput)).toEqual([{ usualPrepMinutes: 30 }])
    expectBackOnEditDetails()
  })

  it('stop the save once the phone box is changed and still wrong', async () => {
    stored.p1 = old()
    await open()
    type('Phone couriers call', '123/457')
    await press()

    expect(sent()).toEqual([])
    expect(box('Phone couriers call')).toHaveFocus()
    expect(saidUnder('Phone couriers call')).toBeTruthy()
    expect(saidUnder('City')).toBeNull()
  })

  it('stop the save once the address is changed and still has no town', async () => {
    stored.p1 = old()
    await open()
    type('Postcode', '38222')
    await press()

    expect(sent()).toEqual([])
    expect(box('City')).toHaveFocus()
    expect(saidUnder('City')).toBeTruthy()
    expect(saidUnder('Phone couriers call')).toBeNull()
  })

  it('an emptied name stops the save', async () => {
    stored.p1 = old()
    await open()
    type('Restaurant name', '')
    await press()

    expect(sent()).toEqual([])
    expect(box('Restaurant name')).toHaveFocus()
    expect(saidUnder('Restaurant name')).toBeTruthy()
  })
})
