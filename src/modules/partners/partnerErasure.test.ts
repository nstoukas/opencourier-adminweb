import { isErasedRestaurant, isLoginErased } from './partnerErasure'

// Row 297 (spec 0078, AC-19): what the page reads from a restaurant's record before it offers anything.
describe('isErasedRestaurant', () => {
  it("is true only with the server's date", () => {
    expect(isErasedRestaurant({ personalErasedAt: new Date('2026-12-10T02:40:00.000Z') })).toBe(true)
    expect(isErasedRestaurant({ personalErasedAt: null })).toBe(false)
  })

  it('is false when an older server leaves the date out', () => {
    expect(isErasedRestaurant({})).toBe(false)
  })
})

describe('isLoginErased', () => {
  it.each([
    ['a login with no email', { userId: 'u-1', email: null }, true],
    ['a login with an email', { userId: 'u-1', email: 'info@taverna.gr' }, false],
    ['no login at all, which never had an email to lose', { userId: null, email: null }, false],
  ])('%s', (_name, partner, expected) => {
    expect(isLoginErased(partner)).toBe(expected)
  })
})
