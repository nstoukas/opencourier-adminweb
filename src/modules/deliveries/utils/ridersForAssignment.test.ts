import type { CourierAdminDto } from '@/backend-admin-sdk'
import { canBeGivenWork, ridersForAssignment } from './ridersForAssignment'

// Build a minimal valid CourierAdminDto so each test only lists the fields it cares about.
function makeCourier(overrides: Partial<CourierAdminDto> & { id: string }): CourierAdminDto {
  return {
    node_uri: null,
    firstName: 'Rider',
    lastName: overrides.id,
    phoneNumber: null,
    status: 'ONLINE',
    deliverySetting: 'MANUAL',
    userId: `u-${overrides.id}`,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    deactivatedAt: null,
    ...overrides,
  }
}

describe('ridersForAssignment (row 219)', () => {
  it('orders riders ONLINE, then LAST_CALL, then OFFLINE while keeping the original order within each group', () => {
    const input = [
      makeCourier({ id: 'off-1', status: 'OFFLINE' }),
      makeCourier({ id: 'lc-1', status: 'LAST_CALL' }),
      makeCourier({ id: 'on-1', status: 'ONLINE' }),
      makeCourier({ id: 'off-2', status: 'OFFLINE' }),
      makeCourier({ id: 'on-2', status: 'ONLINE' }),
      makeCourier({ id: 'lc-2', status: 'LAST_CALL' }),
      makeCourier({ id: 'on-3', status: 'ONLINE' }),
    ]

    const result = ridersForAssignment(input)

    expect(result.map((c) => c.id)).toEqual([
      'on-1',
      'on-2',
      'on-3',
      'lc-1',
      'lc-2',
      'off-1',
      'off-2',
    ])
  })

  it('leaves out deactivated riders regardless of their status', () => {
    const deactivatedAt = new Date('2026-12-01T10:00:00Z')
    const input = [
      makeCourier({ id: 'deact-on', status: 'ONLINE', deactivatedAt }),
      makeCourier({ id: 'deact-lc', status: 'LAST_CALL', deactivatedAt }),
      makeCourier({ id: 'deact-off', status: 'OFFLINE', deactivatedAt }),
      makeCourier({ id: 'active-off', status: 'OFFLINE', deactivatedAt: null }),
      makeCourier({ id: 'active-on', status: 'ONLINE', deactivatedAt: undefined }),
    ]

    const result = ridersForAssignment(input)

    expect(result.map((c) => c.id)).toEqual(['active-on', 'active-off'])
  })

  it('leaves out the excluded rider id when excludeId is provided', () => {
    const input = [
      makeCourier({ id: 'current-rider', status: 'ONLINE' }),
      makeCourier({ id: 'other-off', status: 'OFFLINE' }),
      makeCourier({ id: 'other-on', status: 'ONLINE' }),
    ]

    const result = ridersForAssignment(input, 'current-rider')

    expect(result.map((c) => c.id)).toEqual(['other-on', 'other-off'])
  })

  it('keeps all active riders when excludeId is omitted, null, or does not match any rider', () => {
    const input = [
      makeCourier({ id: 'c-lc', status: 'LAST_CALL' }),
      makeCourier({ id: 'c-on', status: 'ONLINE' }),
    ]

    expect(ridersForAssignment(input).map((c) => c.id)).toEqual(['c-on', 'c-lc'])
    expect(ridersForAssignment(input, null).map((c) => c.id)).toEqual(['c-on', 'c-lc'])
    expect(ridersForAssignment(input, 'someone-else').map((c) => c.id)).toEqual(['c-on', 'c-lc'])
  })

  it('places unknown future statuses after OFFLINE while keeping their relative order', () => {
    // Cast mimics a new backend status arriving before the frontend enum copy knows about it.
    const unknownStatus = 'ON_BREAK' as CourierAdminDto['status']
    const input = [
      makeCourier({ id: 'unk-1', status: unknownStatus }),
      makeCourier({ id: 'off-1', status: 'OFFLINE' }),
      makeCourier({ id: 'unk-2', status: unknownStatus }),
      makeCourier({ id: 'on-1', status: 'ONLINE' }),
    ]

    const result = ridersForAssignment(input)

    expect(result.map((c) => c.id)).toEqual(['on-1', 'off-1', 'unk-1', 'unk-2'])
  })

  it('returns an empty list when given no riders or when every rider is excluded or deactivated', () => {
    expect(ridersForAssignment([])).toEqual([])

    const onlyUnavailable = [
      makeCourier({ id: 'current', status: 'ONLINE' }),
      makeCourier({ id: 'deact', status: 'ONLINE', deactivatedAt: new Date('2026-12-01T10:00:00Z') }),
    ]
    expect(ridersForAssignment(onlyUnavailable, 'current')).toEqual([])
  })

  it('does not mutate the input array', () => {
    const input = [
      makeCourier({ id: 'off-1', status: 'OFFLINE' }),
      makeCourier({ id: 'on-1', status: 'ONLINE' }),
    ]
    const snapshot = input.map((c) => c.id)

    ridersForAssignment(input)

    expect(input.map((c) => c.id)).toEqual(snapshot)
  })
})

describe('canBeGivenWork (row 219)', () => {
  it('returns false for an OFFLINE rider', () => {
    expect(canBeGivenWork(makeCourier({ id: 'c-off', status: 'OFFLINE' }))).toBe(false)
  })

  it('returns true for ONLINE and LAST_CALL riders', () => {
    expect(canBeGivenWork(makeCourier({ id: 'c-on', status: 'ONLINE' }))).toBe(true)
    expect(canBeGivenWork(makeCourier({ id: 'c-lc', status: 'LAST_CALL' }))).toBe(true)
  })

  it('returns true for an unknown future status (false only for OFFLINE)', () => {
    const unknownStatus = 'ON_BREAK' as CourierAdminDto['status']
    expect(canBeGivenWork(makeCourier({ id: 'c-unk', status: unknownStatus }))).toBe(true)
  })
})
