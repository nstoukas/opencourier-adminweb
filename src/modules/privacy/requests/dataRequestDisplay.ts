import type { TFunction } from 'i18next'
import type { DataRequestAdminDto, DataRequestStatus } from '@/backend-admin-sdk'
import { shortId } from '@/utils/shortId'

// Spec 0078 (AC-13): how a data request reads on the list and on its own page.

export const DATA_REQUEST_TABS: { value: DataRequestStatus; labelKey: string }[] = [
  { value: 'OPEN', labelKey: 'privacy.requests.tabs.OPEN' },
  { value: 'CLOSED', labelKey: 'privacy.requests.tabs.CLOSED' },
]

const DAY_MS = 24 * 60 * 60 * 1000

// "3 days left", "Due today", or "Overdue". The server's due moment is the last millisecond of the due day, so a
// request is overdue only once that whole day has passed.
export function dueText(t: TFunction, dueAt: string, now: Date = new Date()): { text: string; overdue: boolean } {
  const left = new Date(dueAt).getTime() - now.getTime()
  if (left < 0) return { text: t('privacy.requests.due.overdue'), overdue: true }
  const days = Math.floor(left / DAY_MS)
  if (days === 0) return { text: t('privacy.requests.due.today'), overdue: false }
  return { text: t('privacy.requests.due.left', { count: days }), overdue: false }
}

// Who the request is about: the rider's or the restaurant's name, a customer's phone while the request is open, or
// only "A customer" once closing erased the phone.
export function subjectText(t: TFunction, request: DataRequestAdminDto): string {
  if (request.subjectName) return request.subjectName
  if (request.phone) return t('privacy.requests.customerPhone', { phone: request.phone })
  return t(`privacy.requests.subject.${request.subjectKind}`, { defaultValue: request.subjectKind })
}

// The same with the end of the rider's or restaurant's id, for the request's own page: a name can be shared (row 408).
export function subjectTextWithId(t: TFunction, request: DataRequestAdminDto): string {
  const id = request.courierId ?? request.partnerId
  return id ? `${subjectText(t, request)} · ${shortId(id)}` : subjectText(t, request)
}

// Typed or stored text, in lower case, without accents and with single spaces: «ΔΙΑΓΡΑΦΗ» and «διαγραφη» both match «διαγραφή».
// `normalize('NFD')` splits each accent off its letter, and the pattern then drops the accents.
export function plainWord(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
}

// What tells people with the same name apart in a list to pick from (row 408): their phone, and the end of their id for
// two that share a phone too. A name nobody shares stands alone. «ΝΙΚΟΣ» and «Νίκος» count as the same name.
export function namesToPick(
  people: { id: string; name: string; phoneNumber?: string | null }[],
): Map<string, string> {
  const uses = new Map<string, number>()
  for (const { name } of people) uses.set(plainWord(name), (uses.get(plainWord(name)) ?? 0) + 1)
  return new Map(
    people.map(({ id, name, phoneNumber }) => [
      id,
      (uses.get(plainWord(name)) ?? 0) > 1 ? [name, phoneNumber, shortId(id)].filter(Boolean).join(' · ') : name,
    ]),
  )
}

// A code the backend adds later reads as itself.
export function kindText(t: TFunction, kind: string): string {
  return t(`privacy.requests.kind.${kind}`, { defaultValue: kind })
}

export function outcomeText(t: TFunction, outcome: string): string {
  return t(`privacy.requests.details.outcome.${outcome}`, { defaultValue: outcome })
}
