import { compactPhone } from './phone'

describe('compactPhone (row 264: restaurant and dispatch phone normalization)', () => {
  it('strips spaces, parentheses, dashes, and dots from valid phone numbers', () => {
    expect(compactPhone('+30 24210 21421')).toBe('+302421021421')
    expect(compactPhone('(2421) 0-21421')).toBe('2421021421')
    expect(compactPhone('+30.24210.21421')).toBe('+302421021421')
    expect(compactPhone('  +30 (24210) 21-421  ')).toBe('+302421021421')
  })

  it('returns empty string when nothing or only formatting characters were typed', () => {
    expect(compactPhone('')).toBe('')
    expect(compactPhone('   ')).toBe('')
    expect(compactPhone('() - .')).toBe('')
  })

  it('accepts boundary digit counts of 3 and 15 digits, with or without a leading +', () => {
    expect(compactPhone('123')).toBe('123')
    expect(compactPhone('+123')).toBe('+123')
    expect(compactPhone('123456789012345')).toBe('123456789012345')
    expect(compactPhone('+123456789012345')).toBe('+123456789012345')
  })

  it('returns null for non-digits, too few digits, too many digits, or misplaced plus signs', () => {
    expect(compactPhone('+30 242x')).toBeNull()
    expect(compactPhone('abc')).toBeNull()
    // Fewer than 3 digits
    expect(compactPhone('1')).toBeNull()
    expect(compactPhone('12')).toBeNull()
    expect(compactPhone('+12')).toBeNull()
    // More than 15 digits
    expect(compactPhone('1234567890123456')).toBeNull()
    expect(compactPhone('+1234567890123456')).toBeNull()
    // Misplaced or repeated +
    expect(compactPhone('++302421021421')).toBeNull()
    expect(compactPhone('24210+21421')).toBeNull()
    expect(compactPhone('+')).toBeNull()
  })
})

// Row 349: a Greek number written with a 0 before it can't be dialled so. The same samples stand in the backend, adminweb
// and the rider app, because each has its own copy of the rule.
describe('compactPhone: a Greek number with an extra 0 (row 349)', () => {
  it.each([
    ['+30 (0)691 234 5678', '+306912345678'],
    ['+30 0691 234 5678', '+306912345678'],
    ['+3006912345678', '+306912345678'],
    ['(+30) (0) 24210-12.345', '+302421012345'],
  ])('%s is kept as %s', (typed, kept) => {
    expect(compactPhone(typed)).toBe(kept)
  })

  it.each([
    ['one digit short', '+30 (0)691 234 567'],
    ['one digit long', '+30 (0)691 234 56789'],
    ['two extra zeros', '+30 00 691 234 5678'],
    ['still a 0 after the extra one', '+30 (0)091 234 5678'],
    ['short', '+30 0112 3456'],
  ])('refuses any other +30 0…: %s (%s)', (_what, typed) => {
    expect(compactPhone(typed)).toBeNull()
  })

  it.each([
    ['Italian, which keeps its 0', '+39 06 6982 1234', '+390669821234'],
    ['French with a 0', '+33 (0)6 12 34 56 78', '+330612345678'],
    ['American, 300 inside', '+1 300 555 0199', '+13005550199'],
    ['Greek without the extra 0', '+30 691 234 5678', '+306912345678'],
    ['Greek with a 0 further in', '+30 690 000 0000', '+306900000000'],
  ])('%s stays as typed: %s', (_what, typed, kept) => {
    expect(compactPhone(typed)).toBe(kept)
  })

  // The dispatch number may be written without a country code; the rule is only about +30.
  it.each([
    ['3001234567', '3001234567'],
    ['0030 24210 12345', '00302421012345'],
    ['24210 12345', '2421012345'],
  ])('without a +, %s stays as typed', (typed, kept) => {
    expect(compactPhone(typed)).toBe(kept)
  })
})
