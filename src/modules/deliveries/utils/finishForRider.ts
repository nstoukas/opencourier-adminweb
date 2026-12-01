import { PICKED_UP_STATUSES } from './cancellationDisplay'
import { INSTANCE_TIMEZONE } from '@/modules/dispatch-stop/dispatchStopDisplay'

// Spec 0055: what the Mark delivered for the rider dialog needs, kept apart from the component so each piece
// can be tested on its own.

// AC-9: the button shows only once the rider has the food (the backend's DELIVERY_PICKED_UP_STATUSES).
export function canFinishForRider(status: string | null | undefined): boolean {
  return !!status && PICKED_UP_STATUSES.includes(status)
}

// The parts of a moment as Athens wall time, read with Intl so a daylight saving change is right.
type WallParts = { year: number; month: number; day: number; hour: number; minute: number }

function athensParts(date: Date): WallParts {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: INSTANCE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  // One part's number by its type; every type asked for above is always present.
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute') }
}

const two = (n: number) => String(n).padStart(2, '0')

// AC-9: the time field's default, the browser's now as Athens wall time in the form a datetime-local input takes
// (YYYY-MM-DDTHH:mm).
export function athensWallTime(now: Date = new Date()): string {
  const p = athensParts(now)
  return `${p.year}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}`
}

// AC-9: an Athens wall time from the time field (YYYY-MM-DDTHH:mm) as a UTC ISO time with Z, what the backend asks
// for. The offset is measured for that very moment, twice, so a time on a daylight saving change day comes out right.
// Null for a value the field should never give (empty or malformed).
export function athensWallTimeToIso(wall: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall)
  if (!match) return null
  const [y, mo, d, h, mi] = match.slice(1).map(Number) as [number, number, number, number, number]
  const asIfUtc = Date.UTC(y, mo - 1, d, h, mi)
  let guess = asIfUtc
  for (let i = 0; i < 2; i++) {
    const p = athensParts(new Date(guess))
    const shownAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    guess = asIfUtc - (shownAsUtc - guess)
  }
  return new Date(guess).toISOString()
}

// AC-9: the delivery's proof rules, as keys of `deliveries.finishDialog.rules.*`, a reminder for the admin
// (no tick, no block). Nothing when none are set.
export type ProofRule = 'signature' | 'identification' | 'picture' | 'pincode' | 'barcodes'

export function proofRules(verification: unknown): ProofRule[] {
  if (!verification || typeof verification !== 'object') return []
  // The backend's dropoffVerification shape (the SDK types it only as `object`).
  const v = verification as {
    signature?: unknown
    identification?: { minAge?: unknown } | null
    picture?: unknown
    pincode?: { enabled?: unknown } | null
    barcodes?: unknown
  }
  const rules: ProofRule[] = []
  if (v.signature === true) rules.push('signature')
  if (typeof v.identification?.minAge === 'number' && v.identification.minAge > 0) rules.push('identification')
  if (v.picture === true) rules.push('picture')
  if (v.pincode?.enabled === true) rules.push('pincode')
  if (Array.isArray(v.barcodes) && v.barcodes.length > 0) rules.push('barcodes')
  return rules
}

// AC-9: whether a refusal says the rider was already set Offline (FINISH_ALREADY_MOVED carries riderSetOffline).
export function riderSetOfflineOf(error: unknown): boolean {
  const e = error as { code?: unknown; riderSetOffline?: unknown } | null
  return !!e && e.code === 'FINISH_ALREADY_MOVED' && e.riderSetOffline === true
}
