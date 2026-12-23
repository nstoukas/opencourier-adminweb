// Spec 0105 (AC-8): the pure rules of the restaurant's address search. The house number rule is spec 0071's, copied
// from request-web's `address.ts`; the last block checks that both copies still agree.
import fs from 'fs'
import path from 'path'
import type { AddressPartsAdminDto, AddressSearchResultAdminDto } from '@/backend-admin-sdk'
import { loadBackendSharedFile } from '@/test-utils/backendCopies'
import { distinctResults, pickedAddress, resultRows, typedHouseNumber } from './addressSearch'

let nextId = 0
function result(
  address: AddressPartsAdminDto,
  display_name = 'somewhere',
  at: { lat?: string; lon?: string } = {},
): AddressSearchResultAdminDto {
  nextId += 1
  return { place_id: nextId, lat: at.lat ?? '39.3622', lon: at.lon ?? '22.9425', display_name, address }
}

const ERMOU = { road: 'Ερμού', city: 'Βόλος', postcode: '38221' }

// Typed text and the number it holds. Also the shared list both copies are compared on.
const TYPED: [string, string | null][] = [
  ['Κουμουνδούρου 20', '20'],
  ['Iasonos 12', '12'],
  ['Ιάσονος 1234', '1234'],
  ['Ιάσονος 12Α', '12Α'],
  ['Ιάσονος 12a', '12a'],
  ['ΙΑΣΟΝΟΣ 20Β', '20Β'],
  ['Κουμουνδούρου 20-22', '20-22'],
  ['Κουμουνδούρου 20 - 22', '20 - 22'],
  ['Κουμουνδούρου 20–22', '20–22'],
  ['Κουμουνδούρου 20/22', '20/22'],
  ['Ιάσονος 10Α-12Β', '10Α-12Β'],
  ['αρ. 20 Ιάσονος', '20'],
  ['ΑΡ. 15 Ιάσονος', '15'],
  ['Νο 20 Ιάσονος', '20'],
  ['Ιάσονος no.20', '20'],
  ['Ιάσονος Νο. 8', '8'],
  ['Ιάσονος, 20, Βόλος', '20'],
  ['Ιάσονος,20', '20'],
  ['Ιάσονος 20,Βόλος', '20'],
  ['Ιάσονος 20.', '20'],
  ['Ιάσονος 20;', '20'],
  ['Ιάσονος 20 όροφος 3', '20'],
  ['25 Μαρτίου', null],
  ['28 Οκτωβρίου', null],
  ['28ης Οκτωβρίου', null],
  ['28η Οκτωβρίου', null],
  ['20 Ιάσονος', null],
  ['25 Μαρτίου 10', '10'],
  ['28 Οκτωβρίου 14Α', '14Α'],
  ['28ης Οκτωβρίου, 42, Βόλος', '42'],
  ['Ιάσονος, 382 21', null],
  ['Ιάσονος 382 21', null],
  ['Ιάσονος 12 382 21', '12'],
  ['Ιάσονος 38221', null],
  ['Ιάσονος 12345', null],
  ['Κουμουνδούρου', null],
  ['123', null],
  ['', null],
  ['   ', null],
]

describe('typedHouseNumber: the house number in what was typed (AC-8, spec 0071)', () => {
  it.each(TYPED)('%j holds %j', (typed, number) => {
    expect(typedHouseNumber(typed)).toBe(number)
  })
})

describe('resultRows: a place as street over town and postcode (AC-8)', () => {
  it('puts the street and number first, the town and postcode under them', () => {
    expect(resultRows(result({ ...ERMOU, house_number: '12' }))).toEqual({
      street: 'Ερμού 12',
      place: 'Βόλος 38221',
    })
  })

  it.each(['city', 'town', 'village', 'suburb', 'neighbourhood', 'city_district'] as const)(
    'takes the town from %s when nothing before it is there',
    (part) => {
      expect(resultRows(result({ road: 'Ερμού', [part]: 'Αγριά' })).place).toBe('Αγριά')
    },
  )

  it('prefers the city over the smaller places', () => {
    expect(resultRows(result({ road: 'Ερμού', city: 'Βόλος', suburb: 'Ανάβρος' })).place).toBe('Βόλος')
  })

  it('shows the whole line when the place has no street', () => {
    expect(resultRows(result({ city: 'Βόλος' }, '  Πλατεία Ελευθερίας, Βόλος  '))).toEqual({
      street: 'Πλατεία Ελευθερίας, Βόλος',
      place: '',
    })
  })
})

describe('distinctResults: up to 5 different places (AC-8)', () => {
  it('keeps one of two places that read the same, whatever the case, accents or long line', () => {
    const first = result(ERMOU, 'Ερμού, Κέντρο, Βόλος')
    const again = result({ road: 'ΕΡΜΟΥ', city: 'Βολος', postcode: '38221' }, 'Ερμού, Βόλος')

    expect(distinctResults([first, again])).toEqual([first])
  })

  it('keeps the same street in another town, postcode or number', () => {
    const places = [
      result(ERMOU),
      result({ ...ERMOU, city: 'Νέα Ιωνία' }),
      result({ ...ERMOU, postcode: '38222' }),
      result({ ...ERMOU, house_number: '3' }),
    ]

    expect(distinctResults(places)).toEqual(places)
  })

  it('answers the first five different places in the order of the service', () => {
    const places = Array.from({ length: 8 }, (_, i) => result({ ...ERMOU, road: `Οδός Α${i}` }))
    // A copy among the first five must not use up one of the five.
    const withCopy = [...places.slice(0, 1), result({ ...ERMOU, road: 'Οδός Α0' }), ...places.slice(1)]

    expect(distinctResults(withCopy)).toEqual(places.slice(0, 5))
  })

  it('answers nothing for nothing', () => {
    expect(distinctResults([])).toEqual([])
  })
})

describe('pickedAddress: what choosing a place puts in the form (AC-8, 344.8)', () => {
  const full = result({
    ...ERMOU,
    house_number: '12',
    country_code: 'gr',
    state: 'Αποκεντρωμένη Διοίκηση Θεσσαλίας - Στερεάς Ελλάδος',
  })

  it('takes street, number, town, postcode, country and point, and no region', () => {
    expect(pickedAddress(full, 'Ερμού 99')).toEqual({
      street: 'Ερμού',
      houseNumber: '12',
      city: 'Βόλος',
      zipCode: '38221',
      countryCode: 'GR',
      latitude: 39.3622,
      longitude: 22.9425,
      numberFromTyping: false,
    })
    expect(pickedAddress(full, '')).not.toHaveProperty('state')
  })

  it('keeps the typed number when the place has none, and says so', () => {
    expect(pickedAddress(result(ERMOU), 'Ερμού 20Α, Βόλος')).toMatchObject({
      houseNumber: '20Α',
      numberFromTyping: true,
    })
  })

  it('leaves the number empty, with nothing to check, when none was typed either', () => {
    expect(pickedAddress(result(ERMOU), '28ης Οκτωβρίου')).toMatchObject({
      houseNumber: '',
      numberFromTyping: false,
    })
  })

  it('adds no typed number to a place without a street name (spec 0071, AC-1)', () => {
    expect(pickedAddress(result({ city: 'Βόλος' }), 'Πλατεία 20')).toMatchObject({
      street: '',
      houseNumber: '',
      numberFromTyping: false,
    })
  })

  it('answers no country when the service gave none', () => {
    expect(pickedAddress(result(ERMOU), '')?.countryCode).toBe('')
  })

  it.each([
    ['', '22.9'],
    ['39.3', 'x'],
  ])('refuses a place with no usable point (lat %j, lon %j)', (lat, lon) => {
    expect(pickedAddress(result(ERMOU, 'x', { lat, lon }), '')).toBeNull()
  })
})

// The folder request-web stands in beside this repo, as the workspace lays them out. OPENCOURIER_REQUEST_WEB_DIR
// moves it. With neither there (a checkout of this repo alone), the comparison is skipped, with a warning.
const requestWeb =
  process.env.OPENCOURIER_REQUEST_WEB_DIR || path.resolve(__dirname, '../../../../../opencourier-request-web')
const theirFile = path.join(requestWeb, 'src/modules/manual-request/utils/address.ts')
const absent = !process.env.OPENCOURIER_REQUEST_WEB_DIR && !fs.existsSync(requestWeb)
if (absent) console.warn(`WARNING: ${requestWeb} is absent. Skipping the comparison of the two address rules.`)

interface Theirs {
  typedHouseNumber: (text: string) => string | null
  townOf: (address: AddressPartsAdminDto) => string
  resultRows: typeof resultRows
  distinctResults: (results: AddressSearchResultAdminDto[], max: number) => AddressSearchResultAdminDto[]
}

const compare = absent ? describe.skip : describe
compare('the copy agrees with request-web’s address rules (spec 0071)', () => {
  let theirs: Theirs
  beforeAll(() => {
    theirs = loadBackendSharedFile<Theirs>(theirFile)
  })

  it('finds the same house number in every shared input', () => {
    const inputs = [...TYPED.map(([typed]) => typed), 'Ερμού 5-7 382 21', 'οδός 3 3', 'Ermou No 4b, Volos']
    expect(inputs.map((typed) => [typed, typedHouseNumber(typed)])).toEqual(
      inputs.map((typed) => [typed, theirs.typedHouseNumber(typed)]),
    )
  })

  const SHARED = [
    result({ ...ERMOU, house_number: ' 12 ' }),
    result(ERMOU),
    result({ road: 'ΕΡΜΟΥ', city: 'Βολος', postcode: '38221' }),
    result({ road: ' Ιάσονος ', town: 'Νέα Ιωνία' }),
    result({ road: 'Ιάσονος', city: '  ', village: 'Αγριά', postcode: ' 38500 ' }),
    result({ road: 'Ιάσονος', city_district: 'Βόλος' }),
    result({ city: 'Βόλος' }, 'Πλατεία Ελευθερίας, Βόλος'),
    result({}, 'πλατεια ελευθεριας βολος'),
    result({ road: 'Α' }),
    result({ road: 'Β' }),
    result({ road: 'Γ' }),
  ]

  it('shows every shared place in the same two lines', () => {
    for (const place of SHARED) expect(resultRows(place)).toEqual({ ...theirs.resultRows(place) })
  })

  it('keeps the same places of a shared list', () => {
    const ids = (list: AddressSearchResultAdminDto[]) => list.map((place) => place.place_id)
    expect(ids(distinctResults(SHARED))).toEqual(ids(Array.from(theirs.distinctResults(SHARED, 5))))
  })
})
