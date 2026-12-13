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
