import { createI18n } from '@/i18n/createI18n'
import type { DataRequestAdminDto } from '@/backend-admin-sdk'
import { dueText, kindText, outcomeText, subjectText } from './dataRequestDisplay'

// Spec 0078 (AC-13): how a request reads. The server's due moment is the last millisecond of the due day (Athens), so
// a request is overdue only once that whole day has passed, never a day early.
describe('dataRequestDisplay (spec 0078, AC-13)', () => {
  const en = createI18n('en').t
  const el = createI18n('el').t
  const NOW = new Date('2026-12-17T10:00:00.000Z')
  // The end of an Athens day (UTC+2 in December).
  const endOfAthensDay = (day: string) => `${day}T21:59:59.999Z`

  const request = (overrides: Partial<DataRequestAdminDto> = {}): DataRequestAdminDto => ({
    id: 'dr-1',
    kind: 'ACCESS',
    subjectKind: 'CUSTOMER',
    phone: '+306912345678',
    courierId: null,
    partnerId: null,
    subjectName: null,
    receivedAt: '2026-12-01T08:00:00.000Z',
    dueAt: endOfAthensDay('2027-01-01'),
    identityConfirmedAt: null,
    status: 'OPEN',
    outcome: null,
    refusalReason: null,
    closedAt: null,
    closedBy: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  })

  describe('dueText', () => {
    it('counts whole days left', () => {
      expect(dueText(en, endOfAthensDay('2026-12-20'), NOW)).toEqual({ text: '3 days left', overdue: false })
      expect(dueText(en, endOfAthensDay('2026-12-18'), NOW)).toEqual({ text: '1 day left', overdue: false })
      expect(dueText(el, endOfAthensDay('2026-12-20'), NOW)).toEqual({ text: 'Απομένουν 3 ημέρες', overdue: false })
      expect(dueText(el, endOfAthensDay('2026-12-18'), NOW)).toEqual({ text: 'Απομένει 1 ημέρα', overdue: false })
    })

    it('the due day itself is "Due today", up to its very last millisecond, and is not overdue', () => {
      const due = endOfAthensDay('2026-12-17')
      expect(dueText(en, due, NOW)).toEqual({ text: 'Due today', overdue: false })
      expect(dueText(en, due, new Date(due))).toEqual({ text: 'Due today', overdue: false })
      expect(dueText(el, due, NOW)).toEqual({ text: 'Λήγει σήμερα', overdue: false })
    })

    it('is overdue only once the whole due day has passed', () => {
      const due = endOfAthensDay('2026-12-16')
      expect(dueText(en, due, NOW)).toEqual({ text: 'Overdue', overdue: true })
      expect(dueText(en, due, new Date(new Date(due).getTime() + 1))).toEqual({ text: 'Overdue', overdue: true })
      expect(dueText(el, due, NOW)).toEqual({ text: 'Εκπρόθεσμο', overdue: true })
    })
  })

  describe('subjectText', () => {
    it('a customer reads with the phone while it is kept, and only as "A customer" once it is gone', () => {
      expect(subjectText(en, request())).toBe('Customer +306912345678')
      expect(subjectText(el, request())).toBe('Πελάτης +306912345678')
      expect(subjectText(en, request({ phone: null, status: 'CLOSED' }))).toBe('A customer')
      expect(subjectText(el, request({ phone: null, status: 'CLOSED' }))).toBe('Πελάτης')
    })

    it('a rider or a restaurant reads by name', () => {
      expect(subjectText(en, request({ subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' }))).toBe(
        'Maria Papa'
      )
      expect(
        subjectText(en, request({ subjectKind: 'RESTAURANT', phone: null, partnerId: 'p-1', subjectName: 'Volos Kitchen' }))
      ).toBe('Volos Kitchen')
    })
  })

  it('a kind or outcome the backend adds later reads as itself', () => {
    expect(kindText(en, 'ERASURE')).toBe('Erase their data')
    expect(kindText(en, 'PORTABILITY')).toBe('PORTABILITY')
    expect(outcomeText(en, 'PARTLY_DONE')).toBe('Partly done')
    expect(outcomeText(el, 'PARTLY_DONE')).toBe('Εν μέρει')
    expect(outcomeText(en, 'SOMETHING_NEW')).toBe('SOMETHING_NEW')
  })
})
