import { EnumCountryCodeAdmin } from '@/backend-admin-sdk'
import { countryOptions } from './countryOptions'

describe('countryOptions (row 264: pickup address country list)', () => {
  const allEnumCodes = Object.values(EnumCountryCodeAdmin)

  it('returns Greece first and the remaining countries sorted by English name', () => {
    const options = countryOptions('en')

    expect(options).toEqual([
      { code: 'GR', name: 'Greece' },
      { code: 'AU', name: 'Australia' },
      { code: 'CA', name: 'Canada' },
      { code: 'MX', name: 'Mexico' },
      { code: 'GB', name: 'United Kingdom' },
      { code: 'US', name: 'United States' },
    ])
  })

  it('returns Ελλάδα first and the remaining countries sorted by Greek name', () => {
    const options = countryOptions('el')

    expect(options[0]).toEqual({ code: 'GR', name: 'Ελλάδα' })
    expect(options.map((o) => o.name)).toEqual([
      'Ελλάδα',
      'Αυστραλία',
      'Ηνωμένες Πολιτείες',
      'Ηνωμένο Βασίλειο',
      'Καναδάς',
      'Μεξικό',
    ])
    expect(options.map((o) => o.code)).toEqual(['GR', 'AU', 'US', 'GB', 'CA', 'MX'])
  })

  it('includes every EnumCountryCodeAdmin value exactly once, with code as the option value', () => {
    for (const lang of ['en', 'el']) {
      const options = countryOptions(lang)
      const codes = options.map((o) => o.code)

      expect(codes).toHaveLength(allEnumCodes.length)
      expect(new Set(codes).size).toBe(allEnumCodes.length)
      expect([...codes].sort()).toEqual([...allEnumCodes].sort())
    }
  })

  it('falls back to the country code when Intl.DisplayNames returns undefined', () => {
    // Spy on Intl.DisplayNames.prototype.of so we can check the fallback without mutating globals.
    const spy = jest.spyOn(Intl.DisplayNames.prototype, 'of').mockReturnValue(undefined)
    try {
      const options = countryOptions('en')
      expect(options[0]).toEqual({ code: 'GR', name: 'GR' })
      expect(options.every((o) => o.name === o.code)).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })
})
