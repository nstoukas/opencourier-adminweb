import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { ChangeHistoryCard, describeSettingValue } from './ChangeHistoryCard'
import type { SettingChangeAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'

// Row 255 (Done when: "every code worded"; review ruling on ChangeHistoryCard.tsx:30): the settings Change history
// words a choice the way the save bar does, the pay policy menu's names and the default policy's name included.
// A value of a setting the page does not know stays as stored.
const en = createI18n('en').t
const el = createI18n('el').t

const mockUseGetSettingChangesQuery = jest.fn()
jest.mock('../../../api/reviewRequestApi', () => ({
  // The card reads `currentData`, this question's own answer (spec 0099): here the mock's `data`.
  useGetSettingChangesQuery: (arg: unknown) => {
    const answer = mockUseGetSettingChangesQuery(arg)
    return { currentData: answer.data, refetch: jest.fn(), ...answer }
  },
}))

describe('describeSettingValue with the setting key (row 255)', () => {
  it('words a choice by its setting, in English and Greek', () => {
    expect(describeSettingValue(en, 'WHENEVER_FITS', 'twoOrderPolicy')).toBe('Whenever the two orders fit')
    expect(describeSettingValue(el, 'WHENEVER_FITS', 'twoOrderPolicy')).toBe('Όποτε ταιριάζουν οι δύο παραγγελίες')
    expect(describeSettingValue(en, 'SHORTAGE_ONLY', 'twoOrderPolicy')).toBe('Only when no free rider is a good fit')
    expect(describeSettingValue(en, 'BEFORE_DROPOFF', 'addOnMoment')).toBe('Any time before the first drop off')
    expect(describeSettingValue(el, 'BEFORE_DROPOFF', 'addOnMoment')).toBe('Οποτεδήποτε πριν από την πρώτη παράδοση')
    expect(describeSettingValue(en, 'FAIRNESS', 'courierMatcherType')).toBe('Fairness')
    expect(describeSettingValue(el, 'FAIRNESS', 'courierMatcherType')).toBe('Δικαιοσύνη')
  })

  it('words the cancellation pay policy', () => {
    expect(describeSettingValue(en, 'FULL_COMPENSATION', 'cancellationPayoutPolicy')).toBe('Full compensation')
    expect(describeSettingValue(el, 'HALF_COMPENSATION', 'cancellationPayoutPolicy')).toBe('Μισή αποζημίωση')
  })

  it('words the names inside the pay policy menu (ruling), keeping the percents', () => {
    const menu = { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50, STORM_RULE: 80 }
    expect(describeSettingValue(en, menu, 'reassignmentPayoutPolicies')).toBe(
      'Full compensation: 100, Half compensation: 50, Storm rule: 80',
    )
    expect(describeSettingValue(el, menu, 'reassignmentPayoutPolicies')).toBe(
      'Πλήρης αποζημίωση: 100, Μισή αποζημίωση: 50, Storm rule: 80',
    )
  })

  it('words the menu\'s default policy, a bare name (ruling)', () => {
    expect(describeSettingValue(en, 'NO_COMPENSATION', 'reassignmentPayoutDefaultPolicy')).toBe('No compensation')
    expect(describeSettingValue(el, 'NO_COMPENSATION', 'reassignmentPayoutDefaultPolicy')).toBe('Καμία αποζημίωση')
  })

  it('words each choice in a list by its setting', () => {
    expect(describeSettingValue(en, ['SHORTAGE_ONLY', 'WHENEVER_FITS'], 'twoOrderPolicy')).toBe(
      'Only when no free rider is a good fit, Whenever the two orders fit',
    )
  })

  it('keeps a value as stored for a setting the page does not know, or with no key', () => {
    expect(describeSettingValue(en, 'WHENEVER_FITS', 'someFutureSetting')).toBe('WHENEVER_FITS')
    expect(describeSettingValue(en, 'WHENEVER_FITS')).toBe('WHENEVER_FITS')
    // Object names outside the policy menu stay as stored too.
    expect(describeSettingValue(en, { FULL_COMPENSATION: 100 }, 'removalReason')).toBe('FULL_COMPENSATION: 100')
  })

  it('keeps a choice the page has no words for yet as stored', () => {
    expect(describeSettingValue(en, 'A_NEW_POLICY_CODE', 'twoOrderPolicy')).toBe('A_NEW_POLICY_CODE')
  })
})

describe('ChangeHistoryCard shows choices in words (row 255)', () => {
  const changes: SettingChangeAdminDto[] = [
    {
      id: 'ch-1',
      key: 'twoOrderPolicy',
      label: 'When two orders may go together',
      subject: null,
      oldValue: 'SHORTAGE_ONLY',
      newValue: 'WHENEVER_FITS',
      at: '2026-12-10T10:00:00Z',
      changedBy: 'maria@coop.gr',
    },
    {
      id: 'ch-2',
      key: 'reassignmentPayoutPolicies',
      label: 'Reassignment payout policies',
      subject: null,
      oldValue: { FULL_COMPENSATION: 100 },
      newValue: { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 },
      at: '2026-12-10T09:00:00Z',
      changedBy: 'maria@coop.gr',
    },
    {
      id: 'ch-3',
      key: 'cancellationPayoutPolicy',
      label: 'Pay when a job is cancelled',
      subject: null,
      oldValue: 'FULL_COMPENSATION',
      newValue: 'HALF_COMPENSATION',
      at: '2026-12-10T08:00:00Z',
      changedBy: 'maria@coop.gr',
    },
  ] as SettingChangeAdminDto[]

  beforeEach(() => {
    mockUseGetSettingChangesQuery.mockReturnValue({
      data: { data: changes, pagination: { currentPage: 1, totalPages: 1, totalItems: 3 } },
      isLoading: false,
      isFetching: false,
      isError: false,
    })
  })

  function rowsIn(language: 'en' | 'el') {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <ChangeHistoryCard />
      </I18nextProvider>,
    )
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    // The value's own box: a cell also carries the column's words for a phone block (spec 0102, AC-14).
    return rows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.querySelector('div')?.textContent))
  }

  it('in English: Before and After in words, never a code', () => {
    const rows = rowsIn('en')
    expect(rows[0]?.slice(2, 4)).toEqual(['Only when no free rider is a good fit', 'Whenever the two orders fit'])
    expect(rows[1]?.slice(2, 4)).toEqual(['Full compensation: 100', 'Full compensation: 100, Half compensation: 50'])
    expect(rows[2]?.slice(2, 4)).toEqual(['Full compensation', 'Half compensation'])
    const text = screen.getByRole('table').textContent ?? ''
    expect(text).not.toMatch(/WHENEVER_FITS|SHORTAGE_ONLY|FULL_COMPENSATION|HALF_COMPENSATION/)
  })

  it('in Greek: Before and After in words', () => {
    const rows = rowsIn('el')
    expect(rows[0]?.slice(2, 4)).toEqual([
      'Μόνο αν λείπει κατάλληλος διανομέας',
      'Όποτε ταιριάζουν οι δύο παραγγελίες',
    ])
    expect(rows[1]?.slice(2, 4)).toEqual(['Πλήρης αποζημίωση: 100', 'Πλήρης αποζημίωση: 100, Μισή αποζημίωση: 50'])
    expect(rows[2]?.slice(2, 4)).toEqual(['Πλήρης αποζημίωση', 'Μισή αποζημίωση'])
  })
})

// Row 390: the change history uses the saved names, and the names' own line lists names, not JSON.
describe('pay policy names in the change history (row 390)', () => {
  const policyNames = {
    RAIN: { el: 'Βροχή', en: 'Downpour' },
    SUN: { el: 'Ήλιος', en: 'Sunshine' },
  }

  it('words the menu, the default and the cancellation rule by the saved name', () => {
    for (const [t, language, rain] of [
      [en, 'en', 'Downpour'],
      [el, 'el', 'Βροχή'],
    ] as const) {
      expect(describeSettingValue(t, { RAIN: 80 }, 'reassignmentPayoutPolicies', language, policyNames)).toBe(`${rain}: 80`)
      expect(describeSettingValue(t, 'RAIN', 'reassignmentPayoutDefaultPolicy', language, policyNames)).toBe(rain)
      expect(describeSettingValue(t, 'RAIN', 'cancellationPayoutPolicy', language, policyNames)).toBe(rain)
    }
  })

  it.each([
    ['en', 'Payout policy names'],
    ['el', 'Ονόματα πολιτικών αμοιβής'],
  ] as const)('in %s: a line with its own label and both languages, so a rename in either shows', (language, label) => {
    mockUseGetSettingChangesQuery.mockReturnValue({
      data: {
        data: [
          {
            id: 'ch-n',
            key: 'reassignmentPayoutPolicyNames',
            label: 'reassignmentPayoutPolicyNames',
            subject: null,
            oldValue: { RAIN: { el: 'Βροχή', en: 'Rain' } },
            newValue: { RAIN: { el: 'Βροχή', en: 'Downpour' }, SUN: { el: 'Ήλιος', en: 'Sunshine' } },
            at: '2026-12-25T10:00:00Z',
            changedBy: 'maria@coop.gr',
          },
        ],
        pagination: { currentPage: 1, totalPages: 1, totalItems: 1 },
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <ChangeHistoryCard policyNames={policyNames} />
      </I18nextProvider>,
    )
    const row = within(screen.getByRole('table')).getAllByRole('row')[1] as HTMLElement
    const cells = within(row).getAllByRole('cell').map((cell) => cell.querySelector('div')?.textContent)
    expect(cells.slice(1, 4)).toEqual([label, 'Βροχή / Rain', 'Βροχή / Downpour, Ήλιος / Sunshine'])
    expect(row.textContent).not.toMatch(/[{}"]|RAIN|SUN\b|reassignmentPayoutPolicyNames/)
  })
})

// Spec 0111 (AC-17): shiftDate and shiftSlot.minRiders in Settings' Change history, in Greek and English.
describe('shift date changes in the change history (spec 0111, AC-17)', () => {
  const closedChristmas = {
    date: '2026-12-25',
    startMinute: 1080,
    endMinute: 1380,
    closed: true,
    riderCap: null,
    note: 'Christmas',
  }
  const smallerCrew = {
    date: '2026-12-25',
    startMinute: 1080,
    endMinute: 1380,
    closed: false,
    riderCap: 2,
    note: null,
  }
  const noteOnly = {
    date: '2026-12-25',
    startMinute: 1080,
    endMinute: 1380,
    closed: false,
    riderCap: null,
    note: 'Rain expected',
  }

  it('describeSettingValue words shiftDate null as "as usual", never "none", in both languages', () => {
    expect(describeSettingValue(en, null, 'shiftDate', 'en')).toBe('as usual')
    expect(describeSettingValue(el, null, 'shiftDate', 'el')).toBe('όπως συνήθως')
    expect(describeSettingValue(en, closedChristmas, 'shiftDate', 'en')).toBe(
      'Friday, 25 December 2026, 18:00 to 23:00: closed (Christmas)',
    )
    expect(describeSettingValue(el, closedChristmas, 'shiftDate', 'el')).toBe(
      'Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: κλειστή (Christmas)',
    )
    expect(describeSettingValue(en, smallerCrew, 'shiftDate', 'en')).toBe(
      'Friday, 25 December 2026, 18:00 to 23:00: up to 2 riders',
    )
    expect(describeSettingValue(el, smallerCrew, 'shiftDate', 'el')).toBe(
      'Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: έως 2 διανομείς',
    )
    expect(describeSettingValue(en, noteOnly, 'shiftDate', 'en')).toBe(
      'Friday, 25 December 2026, 18:00 to 23:00: as usual (Rain expected)',
    )
    expect(describeSettingValue(el, noteOnly, 'shiftDate', 'el')).toBe(
      'Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: όπως συνήθως (Rain expected)',
    )
  })

  it('describeSettingValue words shiftSlot with minRiders in both languages', () => {
    const slotWithMin = { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6, minRiders: 3 }
    expect(describeSettingValue(en, slotWithMin, 'shiftSlot', 'en')).toBe('Friday 19:00 to 23:00, 6 riders, at least 3')
    expect(describeSettingValue(el, slotWithMin, 'shiftSlot', 'el')).toBe(
      'Παρασκευή 19:00 έως 23:00, 6 διανομείς, τουλάχιστον 3',
    )
  })

  it.each([
    [
      'en' as const,
      'Shift on one date',
      'as usual',
      'Friday, 25 December 2026, 18:00 to 23:00: closed (Christmas)',
      'Friday, 25 December 2026, 18:00 to 23:00: up to 2 riders',
    ],
    [
      'el' as const,
      'Βάρδια σε μία ημερομηνία',
      'όπως συνήθως',
      'Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: κλειστή (Christmas)',
      'Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: έως 2 διανομείς',
    ],
  ])('in %s: shows a date changed and a date restored in the table', (language, settingText, asUsual, closedText, capText) => {
    mockUseGetSettingChangesQuery.mockReturnValue({
      data: {
        data: [
          {
            id: 'ch-restore',
            key: 'shiftDate',
            label: 'Shift on one date',
            subject: 'slot-fri',
            oldValue: smallerCrew,
            newValue: null,
            at: '2026-12-24T12:00:00Z',
            changedBy: 'maria@coop.gr',
          },
          {
            id: 'ch-create',
            key: 'shiftDate',
            label: 'Shift on one date',
            subject: 'slot-fri',
            oldValue: null,
            newValue: closedChristmas,
            at: '2026-12-23T10:00:00Z',
            changedBy: 'maria@coop.gr',
          },
        ],
        pagination: { currentPage: 1, totalPages: 1, totalItems: 2 },
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(
      <I18nextProvider i18n={createI18n(language)}>
        <ChangeHistoryCard />
      </I18nextProvider>,
    )

    const rows = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell').map((cell) => cell.querySelector('div')?.textContent))

    // Restored: old change -> as usual
    expect(rows[0]?.slice(1, 4)).toEqual([settingText, capText, asUsual])
    // Created: as usual -> closed (Christmas)
    expect(rows[1]?.slice(1, 4)).toEqual([settingText, asUsual, closedText])
  })
})
