import { restaurantCell, restaurantOptions, type RestaurantAccount } from './restaurantNames'

// Helper to build the Map<id, RestaurantAccount> the deliveries page uses for fast lookup.
function toAccountMap(options: RestaurantAccount[]): Map<string, RestaurantAccount> {
  return new Map(options.map((option) => [option.id, option]))
}

describe('restaurantOptions (row 256: restaurant filter and column labels)', () => {
  it('returns one sorted label per unique account and trims whitespace', () => {
    const result = restaurantOptions(
      [
        { id: 'partner-zorba111', name: 'Zorba Tavern' },
        { id: 'partner-alpha222', name: '  Alpha Bistro  ' },
        { id: 'partner-nosh333', name: 'Nosh' },
      ],
      'No name',
    )

    expect(result).toEqual([
      { id: 'partner-alpha222', name: 'Alpha Bistro', accountName: 'Alpha Bistro' },
      { id: 'partner-nosh333', name: 'Nosh', accountName: 'Nosh' },
      { id: 'partner-zorba111', name: 'Zorba Tavern', accountName: 'Zorba Tavern' },
    ])
  })

  it('adds " · <shortId>" when two accounts share the same name while keeping accountName plain', () => {
    const result = restaurantOptions(
      [
        { id: 'cm1234567890abcdef111111', name: 'R91 Test Kitchen' },
        { id: 'cm1234567890abcdef222222', name: '  R91 Test Kitchen  ' },
        { id: 'cm1234567890abcdef333333', name: 'Souvlaki Bar' },
      ],
      'No name',
    )

    expect(result).toEqual([
      {
        id: 'cm1234567890abcdef111111',
        name: 'R91 Test Kitchen · 111111',
        accountName: 'R91 Test Kitchen',
      },
      {
        id: 'cm1234567890abcdef222222',
        name: 'R91 Test Kitchen · 222222',
        accountName: 'R91 Test Kitchen',
      },
      {
        id: 'cm1234567890abcdef333333',
        name: 'Souvlaki Bar',
        accountName: 'Souvlaki Bar',
      },
    ])
  })

  it('labels empty, whitespace-only, null, or missing names as "<noName> · #<shortId>", never the full id', () => {
    const accounts = [
      { id: 'cm9999999999999999aaa111', name: '' },
      { id: 'cm9999999999999999bbb222', name: '   ' },
      { id: 'cm9999999999999999ccc333', name: null },
      { id: 'cm9999999999999999ddd444' },
    ]

    const enResult = restaurantOptions(accounts, 'No name')
    expect(enResult).toEqual([
      { id: 'cm9999999999999999aaa111', name: 'No name · #aaa111', accountName: null },
      { id: 'cm9999999999999999bbb222', name: 'No name · #bbb222', accountName: null },
      { id: 'cm9999999999999999ccc333', name: 'No name · #ccc333', accountName: null },
      { id: 'cm9999999999999999ddd444', name: 'No name · #ddd444', accountName: null },
    ])
    for (const item of enResult) {
      expect(item.name).not.toBe(item.id)
    }

    // Also respects translated noName text (Greek)
    const elResult = restaurantOptions([{ id: 'cm9999999999999999eee555', name: '' }], 'Χωρίς όνομα')
    expect(elResult).toEqual([
      { id: 'cm9999999999999999eee555', name: 'Χωρίς όνομα · #eee555', accountName: null },
    ])
  })

  it('returns an empty list for empty input', () => {
    expect(restaurantOptions([], 'No name')).toEqual([])
  })
})

describe('restaurantCell (row 256: restaurant column display)', () => {
  const options = restaurantOptions(
    [
      { id: 'partner-unique-111111', name: 'Souvlaki Bar' },
      { id: 'partner-shared-aaaaaa', name: 'R91 Test Kitchen' },
      { id: 'partner-shared-bbbbbb', name: 'R91 Test Kitchen' },
      { id: 'partner-noname-cccccc', name: '' },
    ],
    'No name',
  )
  const accountById = toAccountMap(options)

  it('omits the pickup line when pickupBusinessName matches the account name (case-insensitive)', () => {
    expect(
      restaurantCell(
        { partnerId: 'partner-unique-111111', pickupBusinessName: 'Souvlaki Bar' },
        accountById,
      ),
    ).toEqual({ account: 'Souvlaki Bar', pickup: null })

    expect(
      restaurantCell(
        { partnerId: 'partner-unique-111111', pickupBusinessName: '  souvlaki bar  ' },
        accountById,
      ),
    ).toEqual({ account: 'Souvlaki Bar', pickup: null })

    expect(
      restaurantCell({ partnerId: 'partner-unique-111111', pickupBusinessName: null }, accountById),
    ).toEqual({ account: 'Souvlaki Bar', pickup: null })
  })

  it('shows pickup underneath when pickupBusinessName differs from the account name', () => {
    expect(
      restaurantCell(
        { partnerId: 'partner-unique-111111', pickupBusinessName: 'Downtown Grill' },
        accountById,
      ),
    ).toEqual({ account: 'Souvlaki Bar', pickup: 'Downtown Grill' })
  })

  it('compares pickup against the plain accountName without the shared-name id suffix', () => {
    // Label is "R91 Test Kitchen · aaaaaa", but the restaurant typed its plain name "R91 Test Kitchen".
    // Comparing with accountName avoids repeating "R91 Test Kitchen" on the second line.
    expect(
      restaurantCell(
        { partnerId: 'partner-shared-aaaaaa', pickupBusinessName: 'R91 Test Kitchen' },
        accountById,
      ),
    ).toEqual({ account: 'R91 Test Kitchen · aaaaaa', pickup: null })

    // Case-insensitive match against the plain name also hides the duplicate line.
    expect(
      restaurantCell(
        { partnerId: 'partner-shared-bbbbbb', pickupBusinessName: 'r91 test kitchen' },
        accountById,
      ),
    ).toEqual({ account: 'R91 Test Kitchen · bbbbbb', pickup: null })

    // A genuinely different pickup name still shows underneath.
    expect(
      restaurantCell(
        { partnerId: 'partner-shared-aaaaaa', pickupBusinessName: 'Port Branch' },
        accountById,
      ),
    ).toEqual({ account: 'R91 Test Kitchen · aaaaaa', pickup: 'Port Branch' })
  })

  it('shows the unnamed account label and keeps any typed pickup name underneath', () => {
    expect(
      restaurantCell(
        { partnerId: 'partner-noname-cccccc', pickupBusinessName: 'Corner Grill' },
        accountById,
      ),
    ).toEqual({ account: 'No name · #cccccc', pickup: 'Corner Grill' })

    expect(
      restaurantCell(
        { partnerId: 'partner-noname-cccccc', pickupBusinessName: '   ' },
        accountById,
      ),
    ).toEqual({ account: 'No name · #cccccc', pickup: null })
  })

  it('falls back to pickup name alone before accounts load or for an unknown/null partnerId', () => {
    // Before partners finish loading (empty lookup map)
    expect(
      restaurantCell(
        { partnerId: 'partner-unique-111111', pickupBusinessName: 'Souvlaki Bar' },
        new Map(),
      ),
    ).toEqual({ account: null, pickup: 'Souvlaki Bar' })

    // Unknown partnerId
    expect(
      restaurantCell(
        { partnerId: 'partner-missing-999999', pickupBusinessName: 'Mystery Kitchen' },
        accountById,
      ),
    ).toEqual({ account: null, pickup: 'Mystery Kitchen' })

    // Null or missing partnerId
    expect(
      restaurantCell({ partnerId: null, pickupBusinessName: 'Walk-in Bakery' }, accountById),
    ).toEqual({ account: null, pickup: 'Walk-in Bakery' })

    // Neither account nor pickup available
    expect(
      restaurantCell({ partnerId: null, pickupBusinessName: '  ' }, accountById),
    ).toEqual({ account: null, pickup: null })
  })
})
