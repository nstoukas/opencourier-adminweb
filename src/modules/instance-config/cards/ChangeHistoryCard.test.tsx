import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import {
  ChangeHistoryCard,
  describeSettingValue as rawDescribeSettingValue,
  savedByText,
  settingLabel as rawSettingLabel,
  CHANGE_HISTORY_PAGE_SIZE,
} from './ChangeHistoryCard'
import type { SettingChangeAdminDto } from '@/backend-admin-sdk'
import { OpenSectionContext } from '../openSection'
import type { SectionId } from '../settingSections'
import { createI18n } from '@/i18n/createI18n'

jest.mock('next/router', () => ({ useRouter: () => ({ events: { on: jest.fn(), off: jest.fn() } }) }))

const t = createI18n('en').t
const describeSettingValue = (value: unknown) => rawDescribeSettingValue(t, value)
const settingLabel = (change: { key: string; label: string }, language = 'en') =>
  rawSettingLabel(t, language, change)

const mockUseGetSettingChangesQuery = jest.fn()
jest.mock('../../../api/reviewRequestApi', () => ({
  // The card reads `currentData`, this question's own answer (spec 0099): here the mock's `data`, unless the test
  // gives its own.
  useGetSettingChangesQuery: (arg: any, options: any) => {
    const answer = mockUseGetSettingChangesQuery(arg, options)
    return { currentData: answer.data, refetch: jest.fn(), ...answer }
  },
}))

describe('ChangeHistoryCard (spec 0038, AC-13)', () => {
  describe('describeSettingValue helper', () => {
    it('formats null, undefined, or empty string as "none"', () => {
      expect(describeSettingValue(null)).toBe('none')
      expect(describeSettingValue(undefined)).toBe('none')
      expect(describeSettingValue('')).toBe('none')
    })

    it('formats empty object as "none"', () => {
      expect(describeSettingValue({})).toBe('none')
    })

    it('formats booleans as "on" and "off"', () => {
      expect(describeSettingValue(true)).toBe('on')
      expect(describeSettingValue(false)).toBe('off')
    })

    it('formats numbers and strings plainly', () => {
      expect(describeSettingValue(5000)).toBe('5000')
      expect(describeSettingValue('NEAREST_COURIER')).toBe('NEAREST_COURIER')
    })

    it('formats arrays as comma-separated values', () => {
      expect(describeSettingValue(['VEGAN', 'VEGETARIAN'])).toBe('VEGAN, VEGETARIAN')
      expect(describeSettingValue([true, false])).toBe('on, off')
    })

    it('formats nested objects as name: value pairs', () => {
      expect(describeSettingValue({ paid: true, label: 'Flat tire' })).toBe('paid: on, label: Flat tire')
    })
  })

  describe('settingLabel helper', () => {
    it('uses change.label when provided by backend', () => {
      expect(settingLabel({ key: 'waitPayFreeMinutes', label: 'Delay pay: free minutes' })).toBe(
        'Delay pay: free minutes'
      )
    })

    it('falls back to SETTINGS label map when change.label equals change.key', () => {
      expect(settingLabel({ key: 'quoteBaseFee', label: 'quoteBaseFee' })).toBe('Base fee')
      expect(settingLabel({ key: 'reviewAnswerDays', label: 'reviewAnswerDays' })).toBe(
        'Days to answer a review request'
      )
      expect(settingLabel({ key: 'unknownCustomKey', label: 'unknownCustomKey' })).toBe('unknownCustomKey')
    })
  })

  describe('ChangeHistoryCard component', () => {
    const sampleChanges: SettingChangeAdminDto[] = [
      {
        id: 'ch-1',
        key: 'reviewAnswerDays',
        label: 'Days to answer a review request',
        subject: null,
        oldValue: 14,
        newValue: 7,
        at: '2026-11-19T10:00:00Z',
        changedBy: 'admin@opencourier.gr',
      },
      {
        id: 'ch-2',
        key: 'removalReason',
        label: 'Removal reasons',
        subject: 'rr-puncture',
        oldValue: null,
        newValue: { name: 'Puncture', paid: true },
        at: '2026-11-19T09:30:00Z',
        changedBy: null, // Removed admin fallback
      },
      {
        id: 'ch-3',
        key: 'offerExpiryEnabled',
        label: 'Offer expiry',
        subject: null,
        oldValue: true,
        newValue: false,
        at: '2026-11-18T14:00:00Z',
        changedBy: 'representative@opencourier.gr',
      },
    ]

    beforeEach(() => {
      jest.clearAllMocks()
    })

    it('renders heading "Change history" and description with Athens recordedSince date', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: {
          data: sampleChanges,
          recordedSince: '2026-11-01T00:00:00Z',
          pagination: { currentPage: 1, totalPages: 1, totalItems: 3 },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
      })

      render(<ChangeHistoryCard />)
      expect(screen.getByRole('heading', { name: 'Change history' })).toBeInTheDocument()
      expect(
        screen.getByText(/Recorded since .+ \(Athens time\)\. Riders see the changes that affect their work, without names\./i)
      ).toBeInTheDocument()
    })

    it('renders changes in a table with When, Setting, Before, After, and Saved by with admin login (AC-13)', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: {
          data: sampleChanges,
          pagination: { currentPage: 1, totalPages: 1, totalItems: 3 },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
      })

      render(<ChangeHistoryCard />)

      // Columns
      expect(screen.getByRole('columnheader', { name: 'When' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Setting' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Before' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'After' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Saved by' })).toBeInTheDocument()

      // Row 1: reviewAnswerDays
      expect(screen.getByText('Days to answer a review request')).toBeInTheDocument()
      expect(screen.getByText('14')).toBeInTheDocument()
      expect(screen.getByText('7')).toBeInTheDocument()
      expect(screen.getByText('admin@opencourier.gr')).toBeInTheDocument()

      // Row 2: removalReason with null oldValue ('none') and removed admin
      expect(screen.getByText('none')).toBeInTheDocument()
      expect(screen.getByText('name: Puncture, paid: on')).toBeInTheDocument()
      expect(screen.getByText('a removed admin')).toBeInTheDocument()

      // Row 3: offerExpiryEnabled boolean values
      expect(screen.getByText('on')).toBeInTheDocument()
      expect(screen.getByText('off')).toBeInTheDocument()
      expect(screen.getByText('representative@opencourier.gr')).toBeInTheDocument()
    })

    it('renders honest empty state when no changes exist', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: {
          data: [],
          pagination: { currentPage: 1, totalPages: 1, totalItems: 0 },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
      })

      render(<ChangeHistoryCard />)
      expect(screen.getByText('No change recorded yet.')).toBeInTheDocument()
    })

    it('renders error message when query fails', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: true,
        error: { status: 500 },
      })

      render(<ChangeHistoryCard />)
      expect(
        screen.getByText('The change history could not be loaded. Try again in a moment.')
      ).toBeInTheDocument()
    })

    it('AC-14: 20 a page, with the shared pager: the range, the page, First and Previous off on page 1', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: {
          data: sampleChanges,
          pagination: { currentPage: 1, totalPages: 2, totalItems: 25, nextPage: 2, prevPage: null },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
      })

      render(<ChangeHistoryCard />)

      expect(mockUseGetSettingChangesQuery).toHaveBeenLastCalledWith({ page: 1, perPage: 20 }, { skip: false })
      expect(CHANGE_HISTORY_PAGE_SIZE).toBe(20)
      expect(screen.getByText('1 to 20 of 25')).toBeInTheDocument()
      expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
      const previous = screen.getByRole('button', { name: 'Go to previous page' })
      const next = screen.getByRole('button', { name: 'Go to next page' })
      expect(previous).toHaveAttribute('aria-disabled', 'true')
      expect(next).toHaveAttribute('aria-disabled', 'false')

      fireEvent.click(next)

      expect(mockUseGetSettingChangesQuery).toHaveBeenLastCalledWith({ page: 2, perPage: 20 }, { skip: false })
      expect(screen.getByText('21 to 25 of 25')).toBeInTheDocument()
    })

    it("AC-14 and AC-15: the next page never shows the last page's rows while it loads, and the pager stays", () => {
      const firstPage = { data: sampleChanges, pagination: { currentPage: 1, totalPages: 2, totalItems: 25 } }
      mockUseGetSettingChangesQuery.mockImplementation((arg: { page: number }) =>
        // As RTK Query answers: `data` keeps the last question's answer, `currentData` does not.
        arg.page === 1
          ? { data: firstPage, currentData: firstPage, isFetching: false }
          : { data: firstPage, currentData: undefined, isFetching: true },
      )
      render(<ChangeHistoryCard />)
      expect(screen.getByText('admin@opencourier.gr')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))

      expect(screen.queryByText('admin@opencourier.gr')).toBeNull()
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.getByRole('status')).toHaveTextContent('Loading')
      expect(screen.queryByText('No change recorded yet.')).toBeNull()
      expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    })

    it('AC-15: a failed load offers Try again, which asks again, and never says there is no change', () => {
      const refetch = jest.fn()
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: undefined,
        isFetching: false,
        error: { status: 500 },
        refetch,
      })
      render(<ChangeHistoryCard />)

      expect(screen.getByRole('alert')).toHaveTextContent('The change history could not be loaded.')
      expect(screen.queryByText('No change recorded yet.')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(refetch).toHaveBeenCalledTimes(1)
    })

    it('AC-14: each cell of a phone block carries its words: setting, before, after, when and who', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({
        data: { data: [sampleChanges[0]], pagination: { currentPage: 1, totalPages: 1, totalItems: 1 } },
        isFetching: false,
      })
      render(<ChangeHistoryCard />)

      const cells = within(screen.getByRole('table')).getAllByRole('cell')
      expect(cells.map((cell) => cell.querySelector('span[aria-hidden="true"]')?.textContent)).toEqual([
        'When',
        'Setting',
        'Before',
        'After',
        'Saved by',
      ])
      expect(screen.getByRole('table')).toHaveClass('max-md:block')
    })

    it('AC-5: asks only once its section has been opened, and keeps asking after it is left', () => {
      mockUseGetSettingChangesQuery.mockReturnValue({ data: undefined, isFetching: false })
      const at = (open: SectionId | null) => (
        <OpenSectionContext.Provider value={{ open }}>
          <ChangeHistoryCard />
        </OpenSectionContext.Provider>
      )
      const skips = () => mockUseGetSettingChangesQuery.mock.calls.map((call) => call[1].skip)

      const view = render(at(null))
      view.rerender(at('pricing'))
      expect(skips().every((skip) => skip === true)).toBe(true)

      view.rerender(at('change-history'))
      expect(mockUseGetSettingChangesQuery).toHaveBeenLastCalledWith({ page: 1, perPage: 20 }, { skip: false })

      mockUseGetSettingChangesQuery.mockClear()
      view.rerender(at('pricing'))
      expect(skips().length).toBeGreaterThan(0)
      expect(skips().every((skip) => skip === false)).toBe(true)
    })
  })
})

// Scope row 259, spec 0074 (AC-3b's display, AC-4): the "Saved by" column names the admin; a change the
// app made itself (the startup replacement of a stored SURGE) reads "The app: <reason>", the reason shown
// as the backend stored it; a row with neither is a removed admin's. An old row's stored "SURGE" stays raw.
describe('ChangeHistoryCard, row 259 (spec 0074)', () => {
  const REASON = 'SURGE pricing removed (spec 0074)'
  const en = createI18n('en')
  const el = createI18n('el')

  const appRow: SettingChangeAdminDto = {
    id: 'ch-app',
    key: 'quoteCalculationType',
    label: 'quoteCalculationType',
    subject: null,
    oldValue: 'SURGE',
    newValue: 'BY_DISTANCE',
    at: '2026-12-13T08:00:00Z',
    changedBy: null,
    reason: REASON,
  }

  function renderRows(rows: SettingChangeAdminDto[], i18n = en) {
    mockUseGetSettingChangesQuery.mockReturnValue({
      data: { data: rows, pagination: { currentPage: 1, totalPages: 1, totalItems: rows.length } },
      isLoading: false,
      isFetching: false,
      isError: false,
    })
    return render(
      <I18nextProvider i18n={i18n}>
        <ChangeHistoryCard />
      </I18nextProvider>
    )
  }

  // The last row's cells: When, Setting, Before, After, Saved by.
  function lastRowCells(): HTMLElement[] {
    const last = screen.getAllByRole('row').pop()
    if (!last) throw new Error('the table has no row')
    return within(last).getAllByRole('cell')
  }

  // The texts of the last row's cells: When, Setting, Before, After, Saved by.
  function lastRowTexts(): Array<string | null> {
    // The value's own box: since spec 0102 a cell also carries the column's words for a phone block.
    return lastRowCells().map((cell) => cell.querySelector('div')?.textContent ?? null)
  }

  // The "Saved by" cell of the only row, read by its column (the fifth).
  function savedByCell(): string | null | undefined {
    return lastRowTexts()[4]
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('point 5: savedByText', () => {
    it("an admin's save shows the admin's login, in both languages", () => {
      const change = { changedBy: 'admin@opencourier.gr', reason: null }
      expect(savedByText(en.t, change)).toBe('admin@opencourier.gr')
      expect(savedByText(el.t, change)).toBe('admin@opencourier.gr')
    })

    it("when a row has both changedBy and a reason, the admin's login wins in both languages", () => {
      const change = { changedBy: 'admin@opencourier.gr', reason: REASON }
      expect(savedByText(en.t, change)).toBe('admin@opencourier.gr')
      expect(savedByText(el.t, change)).toBe('admin@opencourier.gr')
    })

    it('no admin and a reason: "The app: <reason>" / «Η εφαρμογή: <reason>», the reason as stored', () => {
      expect(savedByText(en.t, { changedBy: null, reason: REASON })).toBe(`The app: ${REASON}`)
      expect(savedByText(el.t, { changedBy: null, reason: REASON })).toBe(`Η εφαρμογή: ${REASON}`)
    })

    it('no admin and no reason (null, empty, or an older backend that sends no field): a removed admin', () => {
      for (const change of [
        { changedBy: null, reason: null },
        { changedBy: null, reason: '' },
        { changedBy: null },
      ]) {
        expect(savedByText(en.t, change)).toBe('a removed admin')
        expect(savedByText(el.t, change)).toBe('διαχειριστής που αφαιρέθηκε')
      }
    })
  })

  describe('point 5: the card', () => {
    it('the app\'s own change reads "The app: <reason>" under Saved by, never "a removed admin" (English)', () => {
      renderRows([appRow])
      expect(savedByCell()).toBe(`The app: ${REASON}`)
      expect(screen.queryByText('a removed admin')).toBeNull()
    })

    it('the app\'s own change reads «Η εφαρμογή: <reason>» under «Αποθήκευσε» (Greek)', () => {
      renderRows([appRow], el)
      expect(screen.getByRole('columnheader', { name: 'Αποθήκευσε' })).toBeInTheDocument()
      expect(savedByCell()).toBe(`Η εφαρμογή: ${REASON}`)
      expect(screen.queryByText('διαχειριστής που αφαιρέθηκε')).toBeNull()
    })

    it('a row with no admin and a null reason still reads "a removed admin" (English)', () => {
      renderRows([{ ...appRow, reason: null }])
      expect(savedByCell()).toBe('a removed admin')
    })

    it('a row from an older backend (no reason field) reads «διαχειριστής που αφαιρέθηκε» (Greek)', () => {
      const { reason: _dropped, ...olderBackendRow } = appRow
      renderRows([olderBackendRow as SettingChangeAdminDto], el)
      expect(savedByCell()).toBe('διαχειριστής που αφαιρέθηκε')
    })

    it("an admin's row shows the login, in English and Greek", () => {
      const adminRow = { ...appRow, changedBy: 'rep@opencourier.gr', reason: null }
      const { unmount } = renderRows([adminRow])
      expect(savedByCell()).toBe('rep@opencourier.gr')
      unmount()
      renderRows([adminRow], el)
      expect(savedByCell()).toBe('rep@opencourier.gr')
    })

    it('wraps a 200-character reason in the Saved by cell with max-w-xs, breaking long words', () => {
      // SettingChange.reason is up to VarChar(200); an unbroken 200-char token must wrap like Before and After.
      const longReason = 'R'.repeat(200)
      renderRows([{ ...appRow, reason: longReason }])
      const cell = lastRowCells()[4]
      expect(cell).toHaveTextContent(`The app: ${longReason}`)
      expect(cell).toHaveClass('max-w-xs', '[overflow-wrap:anywhere]')
    })
  })

  describe('point 6: an old row that stored SURGE prints it raw', () => {
    it('describeSettingValue keeps "SURGE" as stored, in both languages', () => {
      // Pass the setting key so optionLabel actually checks the enum translations instead of returning raw text unconditionally.
      expect(rawDescribeSettingValue(en.t, 'SURGE', 'quoteCalculationType')).toBe('SURGE')
      expect(rawDescribeSettingValue(el.t, 'SURGE', 'quoteCalculationType')).toBe('SURGE')
    })

    it('the card shows Before "SURGE" and After "BY_DISTANCE" as stored', () => {
      renderRows([appRow])
      const texts = lastRowTexts()
      expect(texts[2]).toBe('SURGE')
      expect(texts[3]).toBe('By distance')
    })
  })
})
