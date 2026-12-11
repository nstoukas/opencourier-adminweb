import type { CourierAdminDto } from '@/backend-admin-sdk'

// Row 219: the order riders are offered in when an admin gives a rider work (Reassign, the hand offer): those who
// can take a job first (Online, then Last call), Offline last, the server's order kept within each.
const STATUS_ORDER: Record<string, number> = { ONLINE: 0, LAST_CALL: 1, OFFLINE: 2 }

// Spec 0051: a deactivated rider is never offered as a choice; `excludeId` leaves out the rider who holds the job.
export function ridersForAssignment(couriers: CourierAdminDto[], excludeId?: string | null): CourierAdminDto[] {
  return couriers
    .filter((c) => c.id !== excludeId && !c.deactivatedAt)
    .map((c, index) => ({ c, index }))
    .sort((a, b) => (STATUS_ORDER[a.c.status] ?? 3) - (STATUS_ORDER[b.c.status] ?? 3) || a.index - b.index)
    .map(({ c }) => c)
}

// An Offline rider would never see the job, and the server refuses them (RIDER_OFFLINE): shown, but not pickable.
export function canBeGivenWork(courier: CourierAdminDto): boolean {
  return courier.status !== 'OFFLINE'
}
