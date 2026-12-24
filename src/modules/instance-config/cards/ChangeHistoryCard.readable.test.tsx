import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import type { SettingChangeAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { ChangeHistoryCard, changedStretch, changeLines, describeSettingValue } from './ChangeHistoryCard'

// Row 389: the settings' change history reads in words: shifts, removal reasons, chat phrases and the instance
// details (saved whole by the server) say what changed, and never show field names or coordinates.
const en = createI18n('en').t
const el = createI18n('el').t

const mockQuery = jest.fn()
jest.mock('../../../api/reviewRequestApi', () => ({
  useGetSettingChangesQuery: (arg: unknown) => {
    const answer = mockQuery(arg)
    return { currentData: answer.data, refetch: jest.fn(), ...answer }
  },
}))

const change = (over: Partial<SettingChangeAdminDto>): SettingChangeAdminDto => ({
  id: 'ch-1',
  key: 'details',
  label: 'details',
  subject: null,
  oldValue: null,
  newValue: null,
  changedBy: 'admin@coop.gr',
  representativeName: null,
  at: '2026-11-18T12:05:00Z',
  ...over,
} as SettingChangeAdminDto)

const area = (x: number) => ({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[x, 39.34]]] }, properties: {} }],
})
const details = { name: 'Volos Co-op', rulesContent: 'Ride safe.', termsOfServiceContent: 'Old terms.', region: area(22.91) }

describe('the setting column (row 389)', () => {
  // The server sends its own English label with each change.
  it.each([
    ['shiftSlot', 'Shift slot (server)', 'Βάρδια'],
    ['removalReason', 'Removal reason (server)', 'Αιτία αποδέσμευσης'],
    ['reassignmentPayoutPolicies', 'Payout policies (server)', 'Πολιτικές αμοιβής σε ανάθεση σε άλλον'],
    ['reassignmentPayoutDefaultPolicy', 'Default policy (server)', 'Προεπιλεγμένη πολιτική αμοιβής σε ανάθεση σε άλλον'],
  ])('%s is named in Greek, and keeps the server label in English', (key, label, greek) => {
    const row = change({ key, label, oldValue: 1, newValue: 2 })
    expect(changeLines(el, 'el', row)[0]?.name).toBe(greek)
    expect(changeLines(en, 'en', row)[0]?.name).toBe(label)
  })
})

describe('values in words (row 389)', () => {
  const slot = { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 }

  it('a shift reads as day, times and riders, never by its field names', () => {
    const greek = describeSettingValue(el, slot, 'shiftSlot', 'el')
    const english = describeSettingValue(en, slot, 'shiftSlot', 'en')
    expect(english).toContain('Friday')
    expect(greek).toContain('Παρασκευή')
    for (const text of [greek, english]) {
      expect(text).toContain('19:00')
      expect(text).toContain('23:00')
      expect(text).toContain('6')
      expect(text).not.toMatch(/weekday|startMinute|riderCap/)
    }
  })

  const reason = { label: 'Flat tyre', labelEl: 'Σκασμένο λάστιχο', paidToRider: true, chargedToRestaurant: false }

  it('a removal reason reads both labels, who is paid and who is charged', () => {
    expect(describeSettingValue(el, reason, 'removalReason', 'el')).toBe(
      'Σκασμένο λάστιχο / Flat tyre, Πληρώνεται στον διανομέα, Δεν χρεώνεται',
    )
    expect(describeSettingValue(el, { ...reason, paidToRider: false, chargedToRestaurant: true }, 'removalReason')).toBe(
      'Σκασμένο λάστιχο / Flat tyre, Δεν πληρώνεται, Χρεώνεται στο κατάστημα',
    )
  })

  it('a reason with no Greek label (an old row) still reads', () => {
    const text = describeSettingValue(el, { ...reason, labelEl: null }, 'removalReason')
    expect(text).toBe('Flat tyre, Πληρώνεται στον διανομέα, Δεν χρεώνεται')
  })

  it('a slot or a reason of another shape falls back to name and value pairs', () => {
    expect(describeSettingValue(en, { weekday: 5 }, 'shiftSlot', 'en')).toBe('weekday: 5')
    expect(describeSettingValue(en, { paidToRider: true }, 'removalReason', 'en')).toBe('paidToRider: on')
  })

  it('chat phrases show both languages, so a change to only the English shows', () => {
    const before = describeSettingValue(el, [{ el: 'Έρχομαι', en: 'Coming' }, { el: 'Ναι', en: '' }], 'chatQuickRepliesCourier')
    const after = describeSettingValue(el, [{ el: 'Έρχομαι', en: 'On my way' }, { el: 'Ναι', en: '' }], 'chatQuickRepliesCourier')
    expect(before).toBe('Έρχομαι / Coming · Ναι')
    expect(after).toBe('Έρχομαι / On my way · Ναι')
  })

  it('an empty list reads as none', () => {
    expect(describeSettingValue(en, [], 'chatQuickRepliesCourier')).toBe('none')
    expect(describeSettingValue(el, [], 'chatQuickRepliesCourier')).toBe('κανένα')
  })
})

describe('the instance details, part by part (row 389)', () => {
  const linesOf = (next: Record<string, unknown>, before: Record<string, unknown> = details) =>
    changeLines(el, 'el', change({ oldValue: before, newValue: next }))

  it('only the terms changed: one line, named for the page, with the changed words and nothing else', () => {
    expect(linesOf({ ...details, termsOfServiceContent: 'New terms.' })).toEqual([
      { key: 'termsOfServiceContent', name: 'Όροι χρήσης', before: 'Old terms.', after: 'New terms.' },
    ])
  })

  it('a name and an area: two lines, and the area never shows coordinates', () => {
    const lines = linesOf({ ...details, name: 'Volos Riders', region: area(22.99) })
    expect(lines.map((line) => line.key).sort()).toEqual(['name', 'region'])
    const region = lines.find((line) => line.key === 'region')
    expect(region).toMatchObject({ before: 'όπως ήταν σχεδιασμένη', after: el('settings.bar.redrawn') })
    expect(JSON.stringify(lines)).not.toMatch(/22\.9|coordinates|Polygon/)
  })

  it('an area drawn for the first time, and one cleared, read as none on the other side', () => {
    expect(linesOf(details, { ...details, region: null })[0]).toMatchObject({ before: 'κανένα' })
    expect(linesOf({ ...details, region: null })[0]).toMatchObject({ after: 'κανένα' })
  })

  it('a key the page does not know is still shown', () => {
    expect(linesOf({ ...details, somethingNew: 'x' })).toEqual([
      { key: 'somethingNew', name: 'somethingNew', before: 'κανένα', after: 'x' },
    ])
  })

  it('a page address is named as one', () => {
    expect(linesOf({ ...details, rulesUrl: 'https://a.example/rules' })[0]?.name).toBe('Διεύθυνση δημόσιας σελίδας')
  })

  it('a save where nothing differs still gives one line', () => {
    expect(linesOf({ ...details, imageUrl: '' })).toEqual([
      { key: 'details', name: 'Στοιχεία εγκατάστασης', before: 'κανένα', after: 'κανένα' },
    ])
  })
})

describe('changedStretch (row 389)', () => {
  const a = 'a'.repeat(100)
  const z = 'z'.repeat(100)

  it.each([
    ['at the start', 'cat sat', 'bat sat', ['cat sat', 'bat sat']],
    ['in the middle', 'the cat sat', 'the dog sat', ['the cat sat', 'the dog sat']],
    ['at the end', 'the cat', 'the cap', ['the cat', 'the cap']],
    ['an empty side', '', 'new', ['', 'new']],
  ])('%s, a short text shows whole', (_name, before, after, shown) => {
    expect(changedStretch(before, after)).toEqual(shown)
  })

  it('a long text shows 40 characters on each side of the change, marked with ellipses', () => {
    expect(changedStretch(`${a}X${z}`, `${a}Y${z}`)).toEqual([
      `…${'a'.repeat(40)}X${'z'.repeat(40)}…`,
      `…${'a'.repeat(40)}Y${'z'.repeat(40)}…`,
    ])
  })

  it('a pure insertion and a pure deletion', () => {
    const around = [`…${'a'.repeat(40)}${'z'.repeat(40)}…`, `…${'a'.repeat(40)}NEW${'z'.repeat(40)}…`]
    expect(changedStretch(`${a}${z}`, `${a}NEW${z}`)).toEqual(around)
    expect(changedStretch(`${a}NEW${z}`, `${a}${z}`)).toEqual([...around].reverse())
  })

  it('repeated letters around the change do not count twice', () => {
    expect(changedStretch('aaaa', 'aaaaa')).toEqual(['aaaa', 'aaaaa'])
    expect(changedStretch(a, `${a}a`)).toEqual([`…${'a'.repeat(40)}`, `…${'a'.repeat(41)}`])
  })

  it('an emoji is never cut in half', () => {
    const [before] = changedStretch(`${'🛵'.repeat(60)}1`, `${'🛵'.repeat(60)}2`)
    expect(before).toBe(`…${'🛵'.repeat(40)}1`)
  })
})

describe('the table (row 389)', () => {
  it('gives each changed part its own line with When and Saved by, and lets long addresses wrap', () => {
    mockQuery.mockReturnValue({
      data: {
        data: [change({ oldValue: details, newValue: { ...details, name: 'Volos Riders', termsOfServiceContent: 'New terms.' } })],
        pagination: { currentPage: 1, totalPages: 1, totalItems: 1 },
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <ChangeHistoryCard />
      </I18nextProvider>,
    )

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      const [when, , before, after, savedBy] = within(row).getAllByRole('cell')
      expect(when).toHaveTextContent('18/11/2026')
      expect(savedBy).toHaveTextContent('admin@coop.gr')
      for (const cell of [before, after, savedBy]) expect(cell).toHaveClass('[overflow-wrap:anywhere]')
    }
  })
})
