import { adminLabel } from './adminLabel'

// Row 268, review ruling on the Major: wherever one label names an admin it reads "Name (login)", the login alone
// when there is no name, so every line stays tied to one account whatever the (free text) name becomes.
// The same shape as the backend's `adminLabel` (src/domains/user/admin-label.ts).
describe('adminLabel (row 268 ruling: "Name (login)")', () => {
  it('a name and a login read "Name (login)"', () => {
    expect(adminLabel('Maria', 'maria@coop.gr')).toBe('Maria (maria@coop.gr)')
  })

  it('the name is trimmed before it is shown', () => {
    expect(adminLabel('  Maria Papa  ', 'maria@coop.gr')).toBe('Maria Papa (maria@coop.gr)')
  })

  it.each([
    ['null', null],
    ['undefined (an older backend sends no name)', undefined],
    ['an empty text', ''],
    ['only spaces', '   '],
  ])('no name (%s): the login alone, never "(login)" or a stray bracket', (_label, name) => {
    expect(adminLabel(name, 'maria@coop.gr')).toBe('maria@coop.gr')
  })

  it('the name never stands alone while a login is known (a self chosen name cannot hide who acted)', () => {
    const label = adminLabel('Kostas', 'maria@coop.gr')
    expect(label).toContain('maria@coop.gr')
    expect(label).not.toBe('Kostas')
  })

  it.each([
    ['both null', null, null],
    ['both undefined', undefined, undefined],
    ['a name of spaces and an empty login', '  ', ''],
  ])('neither a name nor a login (%s): null, so the caller shows its own "an admin"', (_label, name, login) => {
    expect(adminLabel(name, login)).toBeNull()
  })
})
