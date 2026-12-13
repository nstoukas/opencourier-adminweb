import { closedByName } from './sosDisplay'
import type { SosIncidentAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'

// Row 268 (adminweb half, review ruling): who closed an SOS reads "Name (login)" when the admin set a display name,
// the login alone when not. The login keeps this line's order from before: username, else email.

const en = createI18n('en').t
const el = createI18n('el').t

const incident = (closedBy: SosIncidentAdminDto['closedBy']): SosIncidentAdminDto => ({
  id: 'sos-1',
  state: 'CLOSED',
  courier: { id: 'c-1', firstName: 'Kostas', lastName: 'Papadopoulos' },
  deliveryId: null,
  startedAt: '2026-11-03T10:00:00.000Z',
  createdAt: '2026-11-03T10:00:00.000Z',
  safeAt: null,
  falseAlarmAt: null,
  closedAt: '2026-11-03T10:30:00.000Z',
  closedBy,
  outcome: 'RIDER_SAFE',
  note: null,
  pointsDeletedAt: null,
} as SosIncidentAdminDto)

describe('closedByName (row 268)', () => {
  it.each([
    ['en', en],
    ['el', el],
  ])('(%s) a display name reads "Name (username)"', (_language, t) => {
    expect(
      closedByName(incident({ id: 'u-1', username: 'admin_maria', email: 'maria@example.com', displayName: 'Maria P' }), t)
    ).toBe('Maria P (admin_maria)')
  })

  it('a display name with no username reads "Name (email)"', () => {
    expect(
      closedByName(incident({ id: 'u-1', username: null, email: 'maria@example.com', displayName: 'Maria P' }), en)
    ).toBe('Maria P (maria@example.com)')
  })

  it('no display name: the login alone', () => {
    expect(
      closedByName(incident({ id: 'u-1', username: 'admin_maria', email: 'maria@example.com', displayName: null }), en)
    ).toBe('admin_maria')
  })

  it('an older backend that sends no displayName still shows the login', () => {
    expect(closedByName(incident({ id: 'u-1', username: null, email: 'maria@example.com' }), en)).toBe('maria@example.com')
  })

  it('a name of only spaces counts as no name', () => {
    expect(
      closedByName(incident({ id: 'u-1', username: 'admin_maria', email: null, displayName: '  ' }), en)
    ).toBe('admin_maria')
  })

  it.each([
    ['en', en, 'an admin'],
    ['el', el, 'διαχειριστής'],
  ])('(%s) neither a name nor a login: "an admin"', (_language, t, expected) => {
    expect(closedByName(incident({ id: 'u-1', username: null, email: null, displayName: null }), t)).toBe(expected)
  })

  it('not closed: null', () => {
    expect(closedByName(incident(null), en)).toBeNull()
  })
})
