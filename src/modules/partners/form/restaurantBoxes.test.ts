// Spec 0105 (AC-4, AC-11, AC-13): what the two restaurant pages say is wrong, box by box, in both languages.
import { createI18n } from '@/i18n/createI18n'
import {
  EMPTY_RESTAURANT,
  RESTAURANT_BOXES,
  addressChanged,
  hasAddress,
  restaurantProblems,
  type RestaurantValues,
} from './restaurantBoxes'

const t = createI18n('en').t
type Address = RestaurantValues['pickupAddress']

const GOOD: RestaurantValues = {
  ...EMPTY_RESTAURANT,
  name: 'Taverna',
  email: 'taverna@example.com',
  password: 'eight888',
}
const ADDRESS: Address = {
  ...EMPTY_RESTAURANT.pickupAddress,
  street: 'Ermou',
  city: 'Volos',
  latitude: '39.3622',
  longitude: '22.9425',
}
const withAddress = (part: Partial<Address>): RestaurantValues => ({
  ...GOOD,
  pickupAddress: { ...EMPTY_RESTAURANT.pickupAddress, ...part },
})
const wrong = (values: Partial<RestaurantValues>, isNew = true) =>
  Object.keys(restaurantProblems({ ...GOOD, ...values }, isNew, t))

describe('the form before anything is typed', () => {
  it('starts with 15 minutes, Greece, no address and no pin (spec 0023, 344.4, AC-11)', () => {
    expect(EMPTY_RESTAURANT.usualPrepMinutes).toBe('15')
    expect(EMPTY_RESTAURANT.pickupAddress.countryCode).toBe('GR')
    expect(EMPTY_RESTAURANT.pickupAddress.latitude).toBe('')
    expect(EMPTY_RESTAURANT.pickupAddress.longitude).toBe('')
    expect(hasAddress(EMPTY_RESTAURANT.pickupAddress)).toBe(false)
  })
})

describe('restaurantProblems (AC-4)', () => {
  it('says every mistake at once, in the order of the page', () => {
    const problems = restaurantProblems({ ...EMPTY_RESTAURANT, phoneNumber: 'abc', usualPrepMinutes: '' }, true, t)

    expect(Object.keys(problems)).toEqual(['name', 'phoneNumber', 'usualPrepMinutes', 'email', 'password'])
    expect(Object.keys(RESTAURANT_BOXES).slice(0, 5)).toEqual(Object.keys(problems))
  })

  it('finds nothing wrong with a filled form that has no address (AC-13)', () => {
    expect(wrong({})).toEqual([])
  })

  it('needs a name that is not only spaces', () => {
    expect(wrong({ name: '   ' })).toEqual(['name'])
  })

  it.each(['', '  ', '+30 24210 21421', '(2421) 0-21421', '123', '+123456789012345'])(
    'takes the phone %j (row 264)',
    (phoneNumber) => {
      expect(wrong({ phoneNumber })).toEqual([])
    },
  )

  it.each(['12', '1234567890123456', '24210+21421', '++302421021421', '24210x'])(
    'refuses the phone %j (row 264)',
    (phoneNumber) => {
      expect(wrong({ phoneNumber })).toEqual(['phoneNumber'])
    },
  )

  it.each(['0', '15', '90', ' 30 '])('takes %j minutes of preparation', (usualPrepMinutes) => {
    expect(wrong({ usualPrepMinutes })).toEqual([])
  })

  it.each(['', '91', '-1', '1.5', 'ten', '1e1'])('refuses %j minutes of preparation', (usualPrepMinutes) => {
    expect(wrong({ usualPrepMinutes })).toEqual(['usualPrepMinutes'])
  })

  it.each(['', '@', 'a@b', 'a@@b.gr', 'a b@c.gr', 'a@b .gr', 'plain.gr'])(
    'refuses the email %j on Add, by the rider form’s rule',
    (email) => {
      expect(wrong({ email })).toEqual(['email'])
    },
  )

  it('needs a password of 8 characters on Add', () => {
    expect(wrong({ password: '1234567' })).toEqual(['password'])
    expect(wrong({ password: '12345678' })).toEqual([])
  })

  it('asks Edit for no email and no password, which it does not show', () => {
    expect(wrong({ email: '', password: '' }, false)).toEqual([])
  })

  it.each(['en', 'el'] as const)('says each mistake in words, in %s', (language) => {
    const i18n = createI18n(language)
    const problems = restaurantProblems(
      {
        ...EMPTY_RESTAURANT,
        phoneNumber: 'x',
        usualPrepMinutes: 'x',
        pickupAddress: { ...EMPTY_RESTAURANT.pickupAddress, state: 'x' },
      },
      true,
      i18n.t,
    )

    expect(Object.keys(problems)).toHaveLength(8)
    for (const words of Object.values(problems)) expect(words).not.toMatch(/^(partners|server)\./)
    if (language === 'el') for (const words of Object.values(problems)) expect(words).toMatch(/[Ͱ-Ͽ]/)
  })
})

describe('the address: left out as a whole, or with street, town and pin (AC-13)', () => {
  it.each(['street', 'houseNumber', 'city', 'state', 'zipCode', 'latitude', 'longitude'] as const)(
    '%s alone counts as an address',
    (part) => {
      expect(hasAddress({ ...EMPTY_RESTAURANT.pickupAddress, [part]: '1' })).toBe(true)
    },
  )

  it('does not count the country, or spaces', () => {
    expect(hasAddress({ ...EMPTY_RESTAURANT.pickupAddress, countryCode: 'CY', street: '   ' })).toBe(false)
  })

  it.each(['houseNumber', 'state', 'zipCode'] as const)(
    'with only %s filled, asks for pin, street and town',
    (part) => {
      expect(Object.keys(restaurantProblems(withAddress({ [part]: '1' }), true, t))).toEqual(['pin', 'street', 'city'])
    },
  )

  it.each([true, false])('asks a placed pin for its street and town (new restaurant: %s)', (isNew) => {
    const values = withAddress({ latitude: '39.3', longitude: '22.9' })
    expect(Object.keys(restaurantProblems(values, isNew, t))).toEqual(['street', 'city'])
  })

  it('asks a typed street and town for a pin', () => {
    expect(Object.keys(restaurantProblems(withAddress({ street: 'Ermou', city: 'Volos' }), true, t))).toEqual(['pin'])
  })

  it('takes street, town and pin with no number, region or postcode', () => {
    expect(restaurantProblems(withAddress(ADDRESS), true, t)).toEqual({})
  })
})

describe('addressChanged: the address goes whole when any part or the pin changed (AC-6)', () => {
  it('is false for the same parts', () => {
    expect(addressChanged(ADDRESS, { ...ADDRESS })).toBe(false)
  })

  it.each(Object.keys(ADDRESS) as (keyof Address)[])('is true when %s differs', (part) => {
    expect(addressChanged(ADDRESS, { ...ADDRESS, [part]: `${ADDRESS[part]}1` })).toBe(true)
  })
})
