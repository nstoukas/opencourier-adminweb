// Spec 0078 (AC-7): an event that quoted someone loses the words after the co-op's period. The server empties `note` and
// sets `noteErased`; a delivery's history then reads "(text erased)" / «(το κείμενο διαγράφηκε)» there, and the event's
// other values, its time and who did it stay.
// The parity check reads the backend beside this repo (or OPENCOURIER_BACKEND_DIR; REQUIRE_BACKEND=1 makes absence a failure).
import fs from 'fs'
import path from 'path'
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import type { DeliveryEventAdminDto } from '@/backend-admin-sdk'
import { DeliveryEventTimeline } from '@/modules/deliveries/components/DeliveryEventTimeline'
import { getBackendPaths, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import { createI18n } from './createI18n'
import { eventMessageText } from './serverText'

jest.mock('../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))
// Row 390: the timeline reads the policies' names from the dispatch settings; here none are saved.
jest.mock('../api/configApi', () => ({ useGetDispatchSettingsQuery: () => ({}) }))
const mockUseGetDeliveryEventsQuery = jest.fn()
jest.mock('../api/deliveriesApi', () => ({ useGetDeliveryEventsQuery: () => mockUseGetDeliveryEventsQuery() }))

type Language = 'en' | 'el'
const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' }
const i18n = { en: createI18n('en'), el: createI18n('el') }

const textOf = (language: Language, messageCode: string, messageParams: Record<string, unknown>) =>
  eventMessageText(i18n[language], {
    message: 'the stored English sentence',
    messageCode,
    messageParams,
    eventSource: 'OPENCOURIER',
  } as never)

// Every event sentence that quotes someone, found in the texts themselves, so a new one is covered by itself.
const EVENTS = i18n.en.t('server.event', { returnObjects: true }) as unknown as Record<string, string>
const QUOTING = Object.keys(EVENTS).filter((code) => EVENTS[code]?.includes('{{note}}'))

describe('an event whose quoted words were erased (spec 0078, AC-7)', () => {
  it('the list below holds the sentences known to quote someone', () => {
    expect(QUOTING).toEqual(
      expect.arrayContaining([
        'ADMIN_NOTE',
        'RIDER_NOTE',
        'TRANSITION_FAILED',
        'DROPPED_OFF_BY_ADMIN',
        'CANCELED_BY_ADMIN_WITH_NOTE',
        'REASSIGNED_WITH_NOTE',
        'ADMIN_OFFERED_WITH_NOTE',
        'OFFER_WITHDRAWN_BY_ADMIN_WITH_REASON',
        'COURIER_PAID_FOR_WAIT_NOTE',
      ])
    )
  })

  it.each(QUOTING)('%s says so once in each language, never half a sentence', (code) => {
    for (const language of ['en', 'el'] as const) {
      const { text, recordedInEnglish } = textOf(language, code, { note: '', noteErased: true })
      expect(text?.split(ERASED[language])).toHaveLength(2)
      expect(recordedInEnglish).toBe(false)
    }
  })

  it('never shows words that are still there once noteErased is set', () => {
    const { text } = textOf('en', 'ADMIN_NOTE', { note: 'Call Maria on 6912345678', noteErased: true })
    expect(text).toBe('(text erased)')
  })

  it('the pay stays in a sentence that lost its reason', () => {
    const params = { courierId: 'c-1', amount: 150, currency: 'EUR', waitOf: 'PICKUP', note: '', noteErased: true }
    const { text } = textOf('en', 'COURIER_PAID_FOR_WAIT_NOTE', params)
    expect(text).toContain('paid 150 EUR (cents): (text erased); wait')
  })

  it.each([
    ['noteErased missing, as from an older server', {}],
    ['noteErased false', { noteErased: false }],
  ])('the words show while they are held (%s)', (_name, flag) => {
    for (const language of ['en', 'el'] as const) {
      expect(textOf(language, 'ADMIN_NOTE', { note: 'Gate code 12', ...flag }).text).toBe('Gate code 12')
    }
  })

  it('a moved pin and a quoted note are worded apart', () => {
    const { text } = textOf('en', 'DROPOFF_MOVED_BY_RIDER', { metres: 42, from: '1', to: '2', noteErased: true })
    expect(text).not.toContain('erased')
  })

  it.each([
    'CANCELLATION_CORRECTED',
    'CANCELLATION_CORRECTED_CHARGE_ADDED',
    'CANCELLATION_CORRECTED_CHARGE_WAIVED',
    'CANCELLATION_CORRECTED_CHARGE_PUT_BACK',
  ] as const)('%s with an erased note still names both sides in English and Greek, including from UNKNOWN (spec 0110, AC-11)', (code) => {
    const base = { amount: 420, currency: 'EUR', chargeId: 'ch-1', note: 'Secret reason', noteErased: true }

    const enKnown = textOf('en', code, { ...base, from: 'RESTAURANT', to: 'CUSTOMER' })
    expect(enKnown.text).toContain('from the restaurant to the customer')
    expect(enKnown.text).toContain(ERASED.en)
    expect(enKnown.text).not.toContain('Secret reason')
    expect(enKnown.text).not.toContain('(erased)')

    const elKnown = textOf('el', code, { ...base, from: 'RESTAURANT', to: 'CUSTOMER' })
    expect(elKnown.text).toContain('από: το κατάστημα, σε: τον πελάτη')
    expect(elKnown.text).toContain(ERASED.el)
    expect(elKnown.text).not.toContain('Secret reason')
    expect(elKnown.text).not.toContain('(διαγράφηκε)')

    const enUnknown = textOf('en', code, { ...base, from: 'UNKNOWN', to: 'COOP' })
    expect(enUnknown.text).toContain('from not recorded to the co-op')
    expect(enUnknown.text).toContain(ERASED.en)

    const elUnknown = textOf('el', code, { ...base, from: 'UNKNOWN', to: 'COOP' })
    expect(elUnknown.text).toContain('από: άγνωστο, σε: τον συνεταιρισμό')
    expect(elUnknown.text).toContain(ERASED.el)
  })
})

describe('the same event in the history on a delivery\'s page (spec 0078, AC-7)', () => {
  const event = (id: string, overrides: Partial<DeliveryEventAdminDto>): DeliveryEventAdminDto => ({
    id,
    type: 'ADMIN_NOTE',
    actor: 'ADMIN',
    eventSource: 'OPENCOURIER',
    oldStatus: 'ACCEPTED',
    newStatus: 'ACCEPTED',
    transitionSuccessful: true,
    // The server builds its English again after the erase; a reader in Greek must not get it.
    message: '(text erased)',
    createdAt: new Date('2024-07-30T10:05:00Z'),
    ...overrides,
  })

  it.each(['en', 'el'] as const)('%s: the row stays, with its time, and only the words are gone', (language) => {
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: [
        event('e1', { messageCode: 'ADMIN_NOTE', messageParams: { note: '', noteErased: true } }),
        event('e2', { messageCode: 'ADMIN_NOTE', messageParams: { note: 'Gate code 12' }, message: 'Gate code 12' }),
      ],
      isLoading: false,
      isError: false,
      error: undefined,
    })
    render(
      <I18nextProvider i18n={i18n[language]}>
        <DeliveryEventTimeline deliveryId="del-1" />
      </I18nextProvider>
    )
    const rows = screen.getAllByTestId('delivery-event-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(ERASED[language])
    // 10:05 UTC is 13:05 in Athens in summer.
    expect(rows[0]).toHaveTextContent(/13:05/)
    expect(rows[1]).toHaveTextContent('Gate code 12')
    expect(rows[1]).not.toHaveTextContent(ERASED[language])
  })
})

const backendPaths = getBackendPaths()
if (backendPaths.shouldSkip) warnBackendAbsentOnce(backendPaths.backendDir, 'the erased note wording check (spec 0078)')
const describeBackend = backendPaths.shouldSkip ? describe.skip : describe

describeBackend('the same words as the backend (its src/localization/translate.ts)', () => {
  it('uses the backend\'s ERASED_NOTE words in both languages', () => {
    const source = fs.readFileSync(path.join(backendPaths.backendDir, 'src/localization/translate.ts'), 'utf-8')
    const found = source.match(/ERASED_NOTE[^=]*=\s*\{\s*el:\s*'([^']+)',\s*en:\s*'([^']+)'\s*\}/)
    expect(found).not.toBeNull()
    const [, greek, english] = found as RegExpMatchArray
    expect(textOf('en', 'ADMIN_NOTE', { note: '', noteErased: true }).text).toBe(english)
    expect(textOf('el', 'ADMIN_NOTE', { note: '', noteErased: true }).text).toBe(greek)
  })
})
