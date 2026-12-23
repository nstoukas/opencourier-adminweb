// Spec 0105 (AC-10 to AC-14): the pickup point on the two restaurant pages. The real pages over a real Redux store and
// the real RTK Query; only the server, the router, the admin frame and the map are faked. The map itself is tested on
// the real Leaflet in PinPicker.realLeaflet.test.tsx.
// listPages goes first: its fakes must be in place before the pages load.
import { pass, resetListPages, router, server, showPage } from '../../../test-utils/listPages'
import React from 'react'
import { act, fireEvent, screen, within } from '@testing-library/react'
import { resetCoopAreaForTests } from '../../../components/map/coopArea'
import { createI18n } from '../../../i18n/createI18n'
import type { Language } from '../../../i18n/language'
import AddRoute from '../../../pages/partners/new'
import EditRoute from '../../../pages/partners/[partnerId]/edit'

// What the page last gave the map.
let mockMap: any = null
jest.mock('./PinPicker', () => ({
  __esModule: true,
  default: (props: any) => {
    mockMap = props
    return <div id={props.id} tabIndex={0} data-testid="pin-picker" aria-describedby={props.describedBy} />
  },
}))

// area.json: [west, south, east, north]. Its middle is not Volos' own fallback, so the two cannot be mistaken.
const AREA = { bounds: [22.8, 39.2, 23.0, 39.4], maxZoom: 15 }
const VOLOS = { latitude: 39.3622, longitude: 22.9425 }

const square = (west: number, south: number, east: number, north: number) => [
  [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ],
]
const POLYGON = { type: 'Polygon', coordinates: square(22.88, 39.33, 23.02, 39.41) }
const INSIDE = { latitude: 39.36, longitude: 22.94 }
const ATHENS = { latitude: 37.98, longitude: 23.73 }

const ADDRESS = {
  street: 'Ermou',
  houseNumber: '120',
  city: 'Volos',
  state: 'Thessaly',
  zipCode: '38221',
  countryCode: 'GR',
  ...INSIDE,
}

const PARTNER = {
  id: 'p1',
  name: 'Nikos',
  email: 'nikos@volos.test',
  phoneNumber: '+302421012345',
  logo: null,
  webhookUrl: null,
  usualPrepMinutes: 15,
  pickupAddress: ADDRESS as object | null,
}

const PLACE = {
  place_id: 7,
  lat: '39.3601234',
  lon: '22.9409876',
  display_name: 'Iasonos 12, Volos',
  address: {
    road: 'Iasonos',
    house_number: '12',
    city: 'Volos',
    state: 'Αποκεντρωμένη Διοίκηση Θεσσαλίας - Στερεάς Ελλάδος',
    postcode: '383 33',
    country_code: 'gb',
  },
}

const originalFetch = global.fetch

function areaIs(area: object | null) {
  global.fetch = jest.fn(() =>
    Promise.resolve({ status: area ? 200 : 404, json: () => Promise.resolve(area) } as unknown as Response),
  )
}

beforeEach(() => {
  resetListPages()
  resetCoopAreaForTests()
  areaIs(AREA)
  mockMap = null
  server.answers['config.getInstanceConfig'] = () => ({ details: { region: POLYGON } })
  server.answers['partners.createPartner'] = () => ({ id: 'p9', name: 'Nikos' })
  server.answers['partners.updatePartner'] = () => ({ ...PARTNER })
})

afterEach(() => {
  jest.useRealTimers()
  global.fetch = originalFetch
})

async function add(language: Language = 'en') {
  const page = await showPage(AddRoute, language)
  await pass(10)
  return page
}

async function edit(pickupAddress: object | null = ADDRESS, language: Language = 'en') {
  router.query = { partnerId: 'p1' }
  server.answers['partners.getPartner'] = () => ({ ...PARTNER, pickupAddress })
  const page = await showPage(EditRoute, language)
  await pass(10)
  return page
}

const words = (language: Language) => createI18n(language).t.bind(createI18n(language))
const t = words('en')

const box = (label: string) => screen.getByLabelText(label, { exact: true }) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } })
const moveMap = async (point: { latitude: number; longitude: number }) => {
  act(() => {
    mockMap.onMove(point)
  })
  await pass()
}
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await pass(10)
}
const fillAccount = () => {
  type('Restaurant name', 'Nikos')
  type('Sign-in email', 'nikos@volos.test')
  type('Password', 'long-enough-1')
}
const created = () => server.asked('partners.createPartner').map((args) => args[0].partnerCreateAdminInput)
const updated = () => server.asked('partners.updatePartner').map((args) => args[0].partnerUpdateAdminInput)
const point = () => ({ center: mockMap.center, placed: mockMap.placed })
const choose = async (place: object = PLACE, typed = 'iasonos 12') => {
  server.answers['addressSearch.search'] = () => [place]
  type('Search for an address', typed)
  await press('Search')
  fireEvent.click(within(screen.getByRole('list', { name: 'Places found' })).getByRole('button'))
  await pass(10)
}

describe('the map before there is a pin (AC-10, AC-11)', () => {
  it.each(['en', 'el'] as const)(
    'AC-11: a new restaurant opens on the middle of the co-op map, pale, with the line saying what to do (%s)',
    async (language) => {
      await add(language)
      expect(mockMap.center.latitude).toBeCloseTo(39.3, 9)
      expect(mockMap.center.longitude).toBeCloseTo(22.9, 9)
      expect(mockMap.placed).toBe(false)
      const line = {
        en: 'No pin yet. Search for the address or move the map.',
        el: 'Δεν υπάρχει καρφίτσα ακόμη. Αναζητήστε τη διεύθυνση ή μετακινήστε τον χάρτη.',
      }[language]
      expect(screen.getByText(line)).toBeInTheDocument()
    },
  )

  it('AC-11: an existing restaurant with no address also has no pin', async () => {
    await edit(null)
    expect(mockMap.placed).toBe(false)
    expect(mockMap.center.latitude).toBeCloseTo(39.3, 9)
    expect(screen.getByText(t('partners.pickup.pinNotSet'))).toBeInTheDocument()
  })

  it('AC-11: when the area is not known the map opens on Volos', async () => {
    areaIs(null)
    await add()
    expect(mockMap.center).toEqual(VOLOS)
    expect(mockMap.placed).toBe(false)
  })

  it('AC-11: an existing pin is where the map opens, not pale', async () => {
    await edit()
    expect(mockMap.center).toEqual(INSIDE)
    expect(mockMap.placed).toBe(true)
  })

  it.each([
    ['en', 'The pin is at 39.351235, 22.987654. Move the map to change it.'],
    ['el', 'Η καρφίτσα είναι στο 39.351235, 22.987654. Μετακινήστε τον χάρτη για να την αλλάξετε.'],
  ] as const)(
    'AC-11: after the map is moved the line says the point in six decimals, and that is what is saved (%s)',
    async (language, line) => {
      await add(language)
      await moveMap({ latitude: 39.35123456789, longitude: 22.98765432109 })
      expect(screen.getByText(line)).toBeInTheDocument()
      expect(point()).toEqual({ center: { latitude: 39.351235, longitude: 22.987654 }, placed: true })
      expect(screen.queryByText(words(language)('partners.pickup.pinNotSet'))).toBeNull()
    },
  )

  it.each(['en', 'el'] as const)(
    'AC-11: there are no boxes for latitude and longitude, on either page (%s)',
    async (language) => {
      const none = /latitude|longitude|πλάτος|μήκος|συντεταγμ/i
      const shown = await add(language)
      expect(screen.queryByLabelText(none)).toBeNull()
      shown.unmount()
      await edit(ADDRESS, language)
      expect(screen.queryByLabelText(none)).toBeNull()
      expect(Array.from(document.querySelectorAll('input')).map((input) => input.value)).not.toContain(
        String(INSIDE.latitude),
      )
    },
  )
})

describe('Remove the pin (AC-11)', () => {
  it.each([
    ['en', 'Remove the pin'],
    ['el', 'Αφαίρεση καρφίτσας'],
  ] as const)(
    'AC-11: on Add it takes the pin up again and the map takes the keyboard place (%s)',
    async (language, name) => {
      await add(language)
      expect(screen.queryByRole('button', { name })).toBeNull()
      await moveMap(INSIDE)
      screen.getByRole('button', { name }).focus()
      await press(name)
      expect(mockMap.placed).toBe(false)
      expect(mockMap.center.latitude).toBeCloseTo(39.3, 9)
      expect(screen.getByText(words(language)('partners.pickup.pinNotSet'))).toBeInTheDocument()
      expect(screen.queryByRole('button', { name })).toBeNull()
      expect(document.activeElement).toBe(screen.getByTestId('pin-picker'))
    },
  )

  it('AC-11: it is offered on Edit when there was no address as the page opened', async () => {
    await edit(null)
    await moveMap(INSIDE)
    await press('Remove the pin')
    expect(mockMap.placed).toBe(false)
  })

  it('AC-11: it is not offered for a saved address, also after the pin is moved', async () => {
    await edit()
    expect(screen.queryByRole('button', { name: 'Remove the pin' })).toBeNull()
    await moveMap({ latitude: 39.37, longitude: 22.95 })
    expect(screen.queryByRole('button', { name: 'Remove the pin' })).toBeNull()
  })
})

describe('the address boxes (AC-12)', () => {
  const BOXES = ['Street', 'House number', 'City', 'Region', 'Postcode']

  it('AC-12: typing in any box never moves or places the pin', async () => {
    await add()
    const before = point()
    BOXES.forEach((label) => type(label, `typed ${label}`))
    await pass(10)
    expect(point()).toEqual(before)
    expect(screen.getByText(t('partners.pickup.pinNotSet'))).toBeInTheDocument()
  })

  it('AC-12: typing over a saved address leaves its pin where it was, and saves it there', async () => {
    await edit()
    BOXES.forEach((label) => type(label, label === 'House number' ? '7' : `new ${label}`))
    await pass(10)
    expect(point()).toEqual({ center: INSIDE, placed: true })
    await press('Save Changes')
    expect(updated()[0].pickupAddress).toMatchObject({ street: 'new Street', houseNumber: '7', ...INSIDE })
  })

  it('AC-12: the full address line reads as riders will read it, and follows the boxes', async () => {
    await edit()
    expect(screen.getByTestId('pickup-full-address').textContent).toBe('Ermou 120, Volos, Thessaly, 38221 GR')
    type('House number', '7')
    expect(screen.getByTestId('pickup-full-address').textContent).toBe('Ermou 7, Volos, Thessaly, 38221 GR')
    expect(screen.getByText('Full address')).toBeInTheDocument()
  })

  it.each(['en', 'el'] as const)(
    'AC-12: a number written twice is pointed out and no box is changed (%s)',
    async (language) => {
      await edit(ADDRESS, language)
      const w = words(language)
      const hint = w('partners.pickup.numberTwice', { number: '120' })
      expect(hint).toContain('120')
      expect(screen.queryByText(hint)).toBeNull()
      type(w('partners.pickup.street'), 'Ermou 120')
      expect(screen.getByText(hint)).toBeInTheDocument()
      expect(box(w('partners.pickup.street')).value).toBe('Ermou 120')
      expect(box(w('partners.pickup.houseNumber')).value).toBe('120')
    },
  )
})

describe('a chosen place (AC-8 as far as the boxes and pin, 344.8)', () => {
  it('344.8: it fills street, number, town and postcode, takes a known country and moves the pin, but leaves the region', async () => {
    await add()
    fillAccount()
    type('Region', 'Magnesia')
    await choose()
    expect(box('Street').value).toBe('Iasonos')
    expect(box('House number').value).toBe('12')
    expect(box('City').value).toBe('Volos')
    expect(box('Postcode').value).toBe('383 33')
    expect(box('Region').value).toBe('Magnesia')
    expect(point()).toEqual({ center: { latitude: 39.360123, longitude: 22.940988 }, placed: true })
    await press('Add Restaurant')
    expect(created()[0].pickupAddress).toMatchObject({ countryCode: 'GB', state: 'Magnesia' })
  })

  it('344.8: an empty region stays empty', async () => {
    await add()
    await choose()
    expect(box('Region').value).toBe('')
  })

  it.each([
    ['a country the server does not know', 'de'],
    ['no country', undefined],
  ])('AC-8: with %s the country already there is kept', async (_name, country_code) => {
    await edit({ ...ADDRESS, countryCode: 'CA' })
    await choose({ ...PLACE, address: { ...PLACE.address, country_code } })
    await press('Save Changes')
    expect(updated()[0].pickupAddress).toMatchObject({ street: 'Iasonos', countryCode: 'CA' })
  })
})

describe('a restaurant with no address (AC-13)', () => {
  const YELLOW = {
    en: 'Without an address the restaurant cannot send orders. You can add it later.',
    el: 'Χωρίς διεύθυνση το κατάστημα δεν μπορεί να στείλει παραγγελίες. Μπορείτε να την προσθέσετε και αργότερα.',
  }

  it.each(['en', 'el'] as const)(
    'AC-13: Add says so in yellow, and the line goes once a part is filled (%s)',
    async (language) => {
      await add(language)
      const w = words(language)
      const line = screen.getByText(YELLOW[language])
      expect(line.closest('[role="note"]')).not.toBeNull()
      type(w('partners.pickup.zipCode'), '38221')
      expect(screen.queryByText(YELLOW[language])).toBeNull()
      type(w('partners.pickup.zipCode'), '')
      expect(screen.getByText(YELLOW[language])).toBeInTheDocument()
      await moveMap(INSIDE)
      expect(screen.queryByText(YELLOW[language])).toBeNull()
    },
  )

  it('AC-13: Edit does not say it, with an address or without', async () => {
    const shown = await edit(null)
    expect(box('Street')).toBeInTheDocument()
    expect(screen.queryByText(YELLOW.en)).toBeNull()
    shown.unmount()
    await edit()
    expect(screen.queryByText(YELLOW.en)).toBeNull()
  })

  it('AC-13: the address may be left out as a whole', async () => {
    await add()
    fillAccount()
    await press('Add Restaurant')
    expect(created()).toHaveLength(1)
    expect(created()[0].pickupAddress).toBeUndefined()
  })

  it.each(['Street', 'House number', 'City', 'Region', 'Postcode'])(
    'AC-13: with only "%s" filled, street, town and pin are needed',
    async (label) => {
      await add()
      fillAccount()
      type(label, 'x1')
      await press('Add Restaurant')
      expect(created()).toHaveLength(0)
      expect(screen.getByText(t('partners.validation.pinRequired'))).toBeInTheDocument()
      for (const needed of ['Street', 'City']) {
        if (needed === label) continue
        expect(box(needed)).toHaveAttribute('aria-invalid', 'true')
      }
    },
  )

  it.each(['en', 'el'] as const)(
    'AC-13: with the pin alone, street and town are each said under their own box, and go when typed in (%s)',
    async (language) => {
      await add(language)
      const w = words(language)
      type(w('partners.form.name'), 'Nikos')
      type(w('partners.form.signInEmail'), 'nikos@volos.test')
      type(w('partners.form.password'), 'long-enough-1')
      await moveMap(INSIDE)
      await press(w('partners.form.submitAdd'))
      expect(created()).toHaveLength(0)
      expect(box(w('partners.pickup.street'))).toHaveAccessibleDescription(w('partners.validation.streetRequired'))
      expect(box(w('partners.pickup.city'))).toHaveAccessibleDescription(w('partners.validation.cityRequired'))
      expect(screen.queryByText(w('partners.validation.pinRequired'))).toBeNull()
      expect(document.activeElement).toBe(box(w('partners.pickup.street')))
      type(w('partners.pickup.street'), 'Ermou')
      expect(screen.queryByText(w('partners.validation.streetRequired'))).toBeNull()
      expect(screen.getByText(w('partners.validation.cityRequired'))).toBeInTheDocument()
    },
  )

  it('AC-13: a missing pin is said under the map, tied to it, takes the keyboard place, and goes when the map is moved', async () => {
    await add()
    fillAccount()
    type('Street', 'Ermou')
    type('City', 'Volos')
    await press('Add Restaurant')
    const map = screen.getByTestId('pin-picker')
    expect(created()).toHaveLength(0)
    expect(map).toHaveAccessibleDescription(`${t('partners.validation.pinRequired')} ${t('partners.pickup.pinNotSet')}`)
    expect(mockMap.wrong).toBe(true)
    expect(document.activeElement).toBe(map)
    await moveMap(INSIDE)
    expect(screen.queryByText(t('partners.validation.pinRequired'))).toBeNull()
    expect(mockMap.wrong).toBe(false)
  })
})

describe('a pin outside the area (AC-14)', () => {
  const OUTSIDE = {
    en: 'This point is outside the area the co-op serves, so its orders would be refused.',
    el: 'Το σημείο είναι έξω από την περιοχή εξυπηρέτησης, οπότε οι παραγγελίες του δεν θα γίνονταν δεκτές.',
  }

  it.each(['en', 'el'] as const)(
    'AC-14: is said under the map in words, with the frame red, and goes when the pin is back inside (%s)',
    async (language) => {
      await add(language)
      await moveMap(ATHENS)
      expect(screen.getByTestId('pin-picker')).toHaveAccessibleDescription(
        new RegExp(OUTSIDE[language].replace(/[.]/g, '\\.')),
      )
      expect(mockMap.wrong).toBe(true)
      expect(screen.getByText(OUTSIDE[language])).toHaveClass('text-destructive')
      await moveMap(INSIDE)
      expect(screen.queryByText(OUTSIDE[language])).toBeNull()
      expect(mockMap.wrong).toBe(false)
    },
  )

  it('AC-14: stops the save of a new pin, and the map takes the keyboard place', async () => {
    await add()
    fillAccount()
    type('Street', 'Ermou')
    type('City', 'Athens')
    await moveMap(ATHENS)
    await press('Add Restaurant')
    expect(created()).toHaveLength(0)
    expect(document.activeElement).toBe(screen.getByTestId('pin-picker'))
  })

  it('AC-14: stops the save of a moved pin', async () => {
    await edit()
    await moveMap(ATHENS)
    await press('Save Changes')
    expect(updated()).toHaveLength(0)
    expect(document.activeElement).toBe(screen.getByTestId('pin-picker'))
  })

  it('AC-14: a saved pin outside is warned about but does not stop a change of the phone', async () => {
    await edit({ ...ADDRESS, ...ATHENS })
    expect(screen.getByText(OUTSIDE.en)).toBeInTheDocument()
    type('Phone couriers call', '+30 24210 99999')
    await press('Save Changes')
    expect(updated()).toEqual([{ phoneNumber: '+302421099999' }])
  })

  it('AC-14: a saved pin outside does not stop a change of the street, the pin not having moved', async () => {
    await edit({ ...ADDRESS, ...ATHENS })
    type('Street', 'Iasonos')
    await press('Save Changes')
    expect(updated()[0].pickupAddress).toMatchObject({ street: 'Iasonos', ...ATHENS })
  })

  const TWO = [
    { type: 'Feature', geometry: POLYGON },
    { type: 'Feature', geometry: { type: 'Polygon', coordinates: square(23.7, 37.9, 23.8, 38.0) } },
  ]
  const holed = { type: 'Polygon', coordinates: [...square(22, 39, 24, 40), ...square(22.93, 39.35, 22.95, 39.37)] }
  const point1 = { type: 'Point', coordinates: [22, 39] }

  it.each([
    ['a Feature', { type: 'Feature', geometry: POLYGON }, ATHENS, true],
    ['a drawing of one shape', { type: 'FeatureCollection', features: [TWO[0]] }, ATHENS, true],
    ['the second shape of a drawing of two', { type: 'FeatureCollection', features: TWO }, ATHENS, false],
    [
      'neither shape of a drawing of two',
      { type: 'FeatureCollection', features: TWO },
      { latitude: 40.6, longitude: 22.9 },
      true,
    ],
    [
      'a MultiPolygon, inside its second part',
      { type: 'MultiPolygon', coordinates: [POLYGON.coordinates, square(23.7, 37.9, 23.8, 38.0)] },
      ATHENS,
      false,
    ],
    ['a hole in the area', holed, INSIDE, true],
    [
      'a mixed drawing, outside its first shape',
      { type: 'FeatureCollection', features: [TWO[0], { type: 'Feature', geometry: point1 }] },
      ATHENS,
      true,
    ],
    [
      'a mixed drawing whose first shape is not a polygon',
      { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: point1 }, TWO[0]] },
      ATHENS,
      false,
    ],
    ['a shape the server does not check', point1, ATHENS, false],
    ['an empty drawing', { type: 'FeatureCollection', features: [] }, ATHENS, false],
    ['no area drawn', null, ATHENS, false],
  ])('AC-14: by the server rule, %s', async (_name, region, pin, outside) => {
    server.answers['config.getInstanceConfig'] = () => ({ details: { region } })
    await add()
    await moveMap(pin)
    expect(screen.queryByText(OUTSIDE.en) !== null).toBe(outside)
  })

  it('AC-14: nothing is said, and nothing stopped, while the settings have not loaded', async () => {
    delete server.answers['config.getInstanceConfig']
    await add()
    fillAccount()
    type('Street', 'Ermou')
    type('City', 'Athens')
    await moveMap(ATHENS)
    expect(screen.queryByText(OUTSIDE.en)).toBeNull()
    await press('Add Restaurant')
    expect(created()).toHaveLength(1)
  })
})

describe('opening Edit (AC-10)', () => {
  it('AC-10: pressing Save at once sends nothing, also with more than six decimals stored', async () => {
    await edit({ ...ADDRESS, latitude: 39.36000012345, longitude: 22.94000098765 })
    await press('Save Changes')
    expect(updated()).toHaveLength(0)
    expect(router.push).toHaveBeenCalledWith('/partners/p1')
  })
})

// A line that is hidden while empty is not in the screen reader's tree, and its first words are then not read out.
describe('the pin’s message line (AC-10, AC-14)', () => {
  it('is on the page and not hidden while it has nothing to say', async () => {
    await add()
    const line = document.getElementById('restaurant-pin-problem') as HTMLElement
    expect(line).toBeEmptyDOMElement()
    expect(line).toHaveAttribute('role', 'status')
    // jsdom applies no CSS, so the classes are read.
    expect(line.className).not.toMatch(/hidden|invisible/)
  })
})
