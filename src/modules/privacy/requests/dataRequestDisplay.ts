import type { TFunction } from 'i18next'
import type { DataRequestAdminDto, DataRequestStatus } from '@/backend-admin-sdk'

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

// A code the backend adds later reads as itself.
export function kindText(t: TFunction, kind: string): string {
  return t(`privacy.requests.kind.${kind}`, { defaultValue: kind })
}

export function outcomeText(t: TFunction, outcome: string): string {
  return t(`privacy.requests.details.outcome.${outcome}`, { defaultValue: outcome })
}
