import { PartnerAvailabilityChangeAdminDtoFromJSON } from './PartnerAvailabilityAdminDto'
import { ProductReportAdminDtoFromJSON } from './ProductReportAdminDto'
import { UserAdminDtoFromJSON } from './UserAdminDto'

// Row 268: the hand edited mappers that copy an answer field by field must keep the admin's display name, or the
// pages show the login alone however the backend answered (the review: "the shape that hides a field never passed").
describe('hand edited SDK mappers keep the display name (row 268)', () => {
  it('UserAdminDto (auth/me) keeps displayName, and reads a missing or non text one as null', () => {
    expect(UserAdminDtoFromJSON({ id: 'a1', role: 'ADMIN', email: 'maria@coop.gr', displayName: 'Maria' }).displayName).toBe(
      'Maria'
    )
    expect(UserAdminDtoFromJSON({ id: 'a1', role: 'ADMIN', email: 'maria@coop.gr' }).displayName).toBeNull()
    expect(UserAdminDtoFromJSON({ id: 'a1', role: 'ADMIN', email: 'maria@coop.gr', displayName: 42 }).displayName).toBeNull()
  })

  it("a restaurant's availability change keeps actorName beside actorEmail", () => {
    const change = PartnerAvailabilityChangeAdminDtoFromJSON({
      id: 'ch-1',
      action: 'DISABLED',
      actorRole: 'ADMIN',
      actorEmail: 'eleni@coop.gr',
      actorName: 'Eleni',
      createdAt: '2026-11-09T10:00:00.000Z',
    })
    expect(change.actorName).toBe('Eleni')
    expect(change.actorEmail).toBe('eleni@coop.gr')
  })

  it('an availability change from an older backend (no actorName) reads null, not undefined', () => {
    const change = PartnerAvailabilityChangeAdminDtoFromJSON({
      id: 'ch-1',
      action: 'DISABLED',
      actorRole: 'ADMIN',
      actorEmail: 'eleni@coop.gr',
      createdAt: '2026-11-09T10:00:00.000Z',
    })
    expect(change.actorName).toBeNull()
  })

  it('a product report keeps reporterName beside reporterEmail', () => {
    const report = ProductReportAdminDtoFromJSON({
      id: 'r-1',
      deliveryId: 'd-1',
      kind: 'WRONG_ITEM',
      source: 'ADMIN',
      reporterEmail: 'anna@coop.gr',
      reporterName: 'Anna',
      createdAt: '2026-11-09T10:00:00.000Z',
    })
    expect(report.reporterName).toBe('Anna')
    expect(report.reporterEmail).toBe('anna@coop.gr')
  })

  it('a product report from an older backend (no reporterName) reads null', () => {
    const report = ProductReportAdminDtoFromJSON({
      id: 'r-1',
      deliveryId: 'd-1',
      kind: 'WRONG_ITEM',
      source: 'ADMIN',
      reporterEmail: 'anna@coop.gr',
      createdAt: '2026-11-09T10:00:00.000Z',
    })
    expect(report.reporterName).toBeNull()
  })
})
