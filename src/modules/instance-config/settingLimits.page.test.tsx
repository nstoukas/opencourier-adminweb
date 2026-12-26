// Row 252 on the real settings page: a number outside its setting's limits is said under its box and in the
// save bar, in English and Greek, Save turns off and nothing is sent. A saved value left as it is never blocks
// saving another setting; an empty box says only "is empty". The per km rate takes fractions as the backend
// does (review ruling), the base fee does not. Every number box's arrows stay inside its limits.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'
import { createI18n } from '@/i18n/createI18n'
import { NumberField } from './cards/SettingsCards'
import { SETTING_LIMITS } from './settingLimits'
import type { SettingKey } from './settingsDiff'

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

// The page reads the open section from the address and listens to the router's events (spec 0102, AC-1).
jest.mock('next/router', () => {
  const router = { events: { on: jest.fn(), off: jest.fn() } }
  return { useRouter: () => router }
})

jest.mock('next/dynamic', () => () => () => <div data-testid="mock-map">Map</div>)

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigOptionsQuery: jest.fn(),
  useGetInstanceConfigQuery: jest.fn(),
  useSetInstanceConfigMutation: jest.fn(),
}))

jest.mock('../../api/removalRequestApi', () => ({
  useGetRemovalReasonsQuery: jest.fn().mockReturnValue({ data: [], isLoading: false, isError: false }),
  useCreateRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useUpdateRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useRemoveRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
}))

jest.mock('../../api/reviewRequestApi', () => ({
  useGetSettingChangesQuery: jest.fn().mockReturnValue({
    data: { data: [], pagination: { currentPage: 1, totalPages: 1, totalItems: 0 } },
    isLoading: false,
    isFetching: false,
    isError: false,
  }),
}))

const mockUseGetInstanceConfigOptionsQuery = useGetInstanceConfigOptionsQuery as jest.Mock
const mockUseGetInstanceConfigQuery = useGetInstanceConfigQuery as jest.Mock
const mockUseSetInstanceConfigMutation = useSetInstanceConfigMutation as jest.Mock

const options = {
  courierMatcherType: ['NEAREST_COURIER'],
  quoteCalculationType: ['BY_DISTANCE'],
  geoCalculationType: ['HAVERSINE'],
  deliveryDurationCalculationType: ['SIMPLE'],
  courierCompensationCalculationType: ['FROM_QUOTE_FROM'],
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: ['KILOMETERS'],
  currency: ['EUR'],
}

const saved = {
  courierMatcherType: 'NEAREST_COURIER',
  quoteCalculationType: 'BY_DISTANCE',
  geoCalculationType: 'HAVERSINE',
  deliveryDurationCalculationType: 'SIMPLE',
  courierCompensationCalculationType: 'FROM_QUOTE_FROM',
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: 'KILOMETERS',
  currency: 'EUR',
  quoteBaseFee: 200,
  quoteRatePerDistanceUnit: 150,
  feePercentageAmount: 10,
  maxAssignmentDistance: 20,
  maxDriftDistance: 5,
  arrivalRadiusMetres: 50,
  quoteExpirationMinutes: 15,
  defaultCourierPayRate: 250,
  defaultMaxWorkingHours: 8,
  offerExpiryEnabled: true,
  offerExpirySeconds: 60,
  noCourierRetrySeconds: 30,
  reviewAnswerDays: 7,
  reviewCorrectionMaxCents: 2000,
  details: { name: 'Volos Co-op Courier', link: 'https://volos.courier.coop' },
}

const SAVE = { en: 'Save changes', el: 'Αποθήκευση αλλαγών' }

function renderPage(language: 'en' | 'el') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <InstanceConfigurationPage />
    </I18nextProvider>
  )
}

function box(id: string) {
  return document.getElementById(id) as HTMLInputElement
}

// The red line under a box (FieldError), or null.
function errorUnder(id: string): string | null {
  const field = box(id).closest('[data-slot="field"]') as HTMLElement
  return field.querySelector('[data-slot="field-error"]')?.textContent ?? null
}

function helpUnder(id: string): string {
  const field = box(id).closest('[data-slot="field"]') as HTMLElement
  return field.querySelector('[data-slot="field-description"]')?.textContent ?? ''
}

function barBlockers(): string[] {
  const list = document.getElementById('save-all-blockers')
  return list ? Array.from(list.querySelectorAll('li')).map((item) => item.textContent ?? '') : []
}

describe('setting limits on the settings page (row 252)', () => {
  const mockSave = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseGetInstanceConfigOptionsQuery.mockReturnValue({ data: options, isLoading: false })
    mockUseGetInstanceConfigQuery.mockReturnValue({ data: saved, isLoading: false, isFetching: false })
    mockUseSetInstanceConfigMutation.mockReturnValue([mockSave, { isLoading: false }])
    mockSave.mockReturnValue({ unwrap: () => Promise.resolve(saved) })
  })

  // -------------------------------------------------------------------------------------------
  // The page refuses a value outside the limits before saving, under the box and in the bar.
  // -------------------------------------------------------------------------------------------
  describe.each([
    {
      language: 'en' as const,
      max: 'Days to answer a review request must be 14 or less',
      zero: 'Days to answer a review request cannot be 0: every review request would be overdue the moment it was sent',
      off: 'Arrival radius (metres) must be 20 or more, or 0 to switch arrival detection off',
    },
    {
      language: 'el' as const,
      max: 'Ημέρες για απάντηση σε αίτημα επανεξέτασης: το πολύ 14',
      zero:
        'Ημέρες για απάντηση σε αίτημα επανεξέτασης: δεν μπορεί να είναι 0, γιατί κάθε αίτημα επανεξέτασης θα είχε καθυστερήσει τη στιγμή που στάλθηκε',
      off: 'Ακτίνα άφιξης (μέτρα): τουλάχιστον 20, ή 0 για να κλείσει ο εντοπισμός άφιξης',
    },
  ])('in $language', ({ language, max, zero, off }) => {
    it('says a value above the maximum under the box and in the bar, turns Save off and sends nothing', () => {
      renderPage(language)
      fireEvent.change(box('reviewAnswerDays'), { target: { value: '15' } })

      expect(errorUnder('reviewAnswerDays')).toBe(max)
      expect(box('reviewAnswerDays')).toHaveAttribute('aria-invalid', 'true')
      expect(barBlockers()).toEqual([max])
      const save = screen.getByRole('button', { name: SAVE[language] })
      expect(save).toBeDisabled()
      fireEvent.click(save)
      expect(mockSave).not.toHaveBeenCalled()
    })

    it('refuses 0 where the backend refuses it, saying why', () => {
      renderPage(language)
      fireEvent.change(box('reviewAnswerDays'), { target: { value: '0' } })

      expect(errorUnder('reviewAnswerDays')).toBe(zero)
      expect(barBlockers()).toEqual([zero])
      expect(screen.getByRole('button', { name: SAVE[language] })).toBeDisabled()
    })

    it('words a value under an off switch setting\'s minimum with what 0 switches off, and lets 0 itself save', async () => {
      renderPage(language)
      fireEvent.change(box('arrivalRadiusMetres'), { target: { value: '10' } })
      expect(errorUnder('arrivalRadiusMetres')).toBe(off)
      expect(barBlockers()).toEqual([off])
      expect(screen.getByRole('button', { name: SAVE[language] })).toBeDisabled()

      fireEvent.change(box('arrivalRadiusMetres'), { target: { value: '0' } })
      expect(errorUnder('arrivalRadiusMetres')).toBeNull()
      expect(barBlockers()).toEqual([])
      fireEvent.click(screen.getByRole('button', { name: SAVE[language] }))
      await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ arrivalRadiusMetres: 0 }))
    })

    it('saves a value inside the limits with no line under the box', async () => {
      renderPage(language)
      fireEvent.change(box('reviewAnswerDays'), { target: { value: '14' } })
      expect(errorUnder('reviewAnswerDays')).toBeNull()
      expect(box('reviewAnswerDays')).not.toHaveAttribute('aria-invalid')
      fireEvent.click(screen.getByRole('button', { name: SAVE[language] }))
      await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ reviewAnswerDays: 14 }))
    })
  })

  it('never blocks saving another setting over a stored value outside the limits that was left as it is', async () => {
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: { ...saved, reviewAnswerDays: 20 },
      isLoading: false,
      isFetching: false,
    })
    renderPage('en')
    fireEvent.change(box('maxDriftDistance'), { target: { value: '30' } })

    expect(barBlockers()).toEqual([])
    const save = screen.getByRole('button', { name: SAVE.en })
    expect(save).not.toBeDisabled()
    fireEvent.click(save)
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))
    expect(mockSave.mock.calls[0][0]).not.toHaveProperty('reviewAnswerDays')
  })

  it.each([
    ['en' as const, 'Days to answer a review request is empty'],
    ['el' as const, 'Ημέρες για απάντηση σε αίτημα επανεξέτασης: είναι κενό'],
  ])('an emptied box gives only its "is empty" line in the bar (%s)', (language, empty) => {
    renderPage(language)
    fireEvent.change(box('reviewAnswerDays'), { target: { value: '' } })
    expect(barBlockers()).toEqual([empty])
    expect(screen.getByRole('button', { name: SAVE[language] })).toBeDisabled()
  })

  // -------------------------------------------------------------------------------------------
  // Review ruling: the per km rate takes fractions, as the backend does; the base fee stays whole cents.
  // -------------------------------------------------------------------------------------------
  describe('the per km rate and the base fee (review ruling)', () => {
    it('saves a fractional per km rate as the number typed, with no line under the box', async () => {
      renderPage('en')
      fireEvent.change(box('quoteRatePerDistanceUnit'), { target: { value: '87.5' } })
      expect(errorUnder('quoteRatePerDistanceUnit')).toBeNull()
      expect(barBlockers()).toEqual([])
      fireEvent.click(screen.getByRole('button', { name: SAVE.en }))
      await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ quoteRatePerDistanceUnit: 87.5 }))
    })

    it.each([
      ['en' as const, 'Rate per km cannot be negative', 'Rate per km is empty'],
      ['el' as const, 'Χρέωση ανά km: δεν μπορεί να είναι αρνητικό', 'Χρέωση ανά km: είναι κενό'],
    ])('refuses a negative rate and an empty rate in its own words (%s)', (language, negative, empty) => {
      renderPage(language)
      fireEvent.change(box('quoteRatePerDistanceUnit'), { target: { value: '-1' } })
      expect(barBlockers()).toEqual([negative])
      expect(screen.getByRole('button', { name: SAVE[language] })).toBeDisabled()

      fireEvent.change(box('quoteRatePerDistanceUnit'), { target: { value: '' } })
      expect(barBlockers()).toEqual([empty])
    })

    it('still refuses a fractional base fee, and sends nothing', () => {
      renderPage('en')
      fireEvent.change(box('quoteBaseFee'), { target: { value: '12.5' } })
      expect(barBlockers().length).toBeGreaterThan(0)
      expect(barBlockers().join(' ')).toMatch(/whole number of cents/)
      const save = screen.getByRole('button', { name: SAVE.en })
      expect(save).toBeDisabled()
      fireEvent.click(save)
      expect(mockSave).not.toHaveBeenCalled()
    })
  })

  // -------------------------------------------------------------------------------------------
  // Every number setting shows its range: the five boxes whose help had none now end with one.
  // -------------------------------------------------------------------------------------------
  it.each([
    [
      'en' as const,
      {
        maxAssignmentDistance: 'Allowed: more than 0.',
        quoteExpirationMinutes: 'Allowed: more than 0.',
        maxDriftDistance: 'Allowed: 0 or more.',
        defaultCourierPayRate: 'Allowed: 0 or more.',
        defaultMaxWorkingHours: 'Allowed: more than 0.',
      },
    ],
    [
      'el' as const,
      {
        maxAssignmentDistance: 'Επιτρέπεται: πάνω από 0.',
        quoteExpirationMinutes: 'Επιτρέπεται: πάνω από 0.',
        maxDriftDistance: 'Επιτρέπεται: 0 ή περισσότερο.',
        defaultCourierPayRate: 'Επιτρέπεται: 0 ή περισσότερο.',
        defaultMaxWorkingHours: 'Επιτρέπεται: πάνω από 0.',
      },
    ],
  ])('the five boxes whose help had no range end with one (%s)', (language, lines) => {
    renderPage(language)
    for (const [id, line] of Object.entries(lines)) {
      expect([id, helpUnder(id).endsWith(line)]).toEqual([id, true])
    }
  })
})

// -----------------------------------------------------------------------------------------------
// Every number box, walked through the table: its arrows stay inside the limits (and above 0 where 0
// is refused), a value outside them is said under the box, and an error the card passes in comes first.
// -----------------------------------------------------------------------------------------------
describe('NumberField reads its limits by key (row 252)', () => {
  const keys = Object.keys(SETTING_LIMITS) as SettingKey[]

  it.each(keys)('%s: arrows inside the limits, a value past them said under the box', (key) => {
    const limit = SETTING_LIMITS[key] ?? {}
    const { rerender } = render(
      <NumberField id={key} label="Setting" value="" disabled={false} onChange={() => undefined} />
    )
    const input = box(key)
    const expectedMin = limit.zeroSwitchesOff ? 0 : limit.min ?? (limit.zeroRefused ? 1 : 0)
    expect(input).toHaveAttribute('min', String(expectedMin))
    if (limit.max !== undefined) expect(input).toHaveAttribute('max', String(limit.max))
    else expect(input).not.toHaveAttribute('max')

    const outside = limit.max !== undefined ? limit.max + 1 : -1
    rerender(<NumberField id={key} label="Setting" value={String(outside)} disabled={false} onChange={() => undefined} />)
    const expected = limit.max !== undefined ? `Setting must be ${limit.max} or less` : 'Setting cannot be negative'
    expect(errorUnder(key)).toBe(expected)
    expect(input).toHaveAttribute('aria-invalid', 'true')

    rerender(
      <NumberField
        id={key}
        label="Setting"
        value={String(outside)}
        error="An error the card passes in"
        disabled={false}
        onChange={() => undefined}
      />
    )
    expect(errorUnder(key)).toBe('An error the card passes in')
  })

  it('says the refusal in Greek under the box', () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <NumberField id="reviewAnswerDays" label="Ημέρες" value="15" disabled={false} onChange={() => undefined} />
      </I18nextProvider>
    )
    expect(errorUnder('reviewAnswerDays')).toBe('Ημέρες: το πολύ 14')
    expect(within(box('reviewAnswerDays').closest('[data-slot="field"]') as HTMLElement).getByText('Ημέρες')).toBeInTheDocument()
  })
})

// Spec 0112 (AC-1, AC-5, AC-21): weatherSupplementPercent in Rider pay, 0 to 50 whole numbers, saved under its key.
describe('weatherSupplementPercent on the settings page (spec 0112, AC-1, AC-5, AC-21)', () => {
  const mockSave = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseGetInstanceConfigOptionsQuery.mockReturnValue({ data: options, isLoading: false })
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: { ...saved, weatherSupplementPercent: 0 },
      isLoading: false,
      isFetching: false,
    })
    mockUseSetInstanceConfigMutation.mockReturnValue([mockSave, { isLoading: false }])
    mockSave.mockReturnValue({ unwrap: () => Promise.resolve({ ...saved, weatherSupplementPercent: 20 }) })
  })

  it('lives in Rider pay with the spec label in English and Greek', () => {
    const { unmount } = renderPage('en')
    const riderPayEn = document.querySelector('[data-section="rider-pay"]') as HTMLElement
    expect(within(riderPayEn).getByLabelText('Harsh weather supplement (%)')).toBe(box('weatherSupplementPercent'))
    unmount()

    renderPage('el')
    const riderPayEl = document.querySelector('[data-section="rider-pay"]') as HTMLElement
    expect(within(riderPayEl).getByLabelText('Προσαύξηση κακοκαιρίας (%)')).toBe(box('weatherSupplementPercent'))
  })

  it.each([
    ['-1', 'Harsh weather supplement (%) cannot be negative'],
    ['51', 'Harsh weather supplement (%) must be 50 or less'],
    ['12.5', 'Harsh weather supplement (%) must be a whole number'],
  ])('refuses %s in the save bar, disables Save, and sends nothing', (badValue, expectedBlocker) => {
    renderPage('en')
    fireEvent.change(box('weatherSupplementPercent'), { target: { value: badValue } })

    expect(errorUnder('weatherSupplementPercent')).toBe(expectedBlocker)
    expect(barBlockers()).toEqual([expectedBlocker])
    const save = screen.getByRole('button', { name: SAVE.en })
    expect(save).toBeDisabled()
    fireEvent.click(save)
    expect(mockSave).not.toHaveBeenCalled()
  })

  it('refuses an emptied weatherSupplementPercent box in the save bar and sends nothing', () => {
    renderPage('en')
    fireEvent.change(box('weatherSupplementPercent'), { target: { value: '' } })

    expect(barBlockers()).toEqual(['Harsh weather supplement (%) is empty'])
    const save = screen.getByRole('button', { name: SAVE.en })
    expect(save).toBeDisabled()
    fireEvent.click(save)
    expect(mockSave).not.toHaveBeenCalled()
  })

  it.each([
    ['20', 20],
    ['50', 50],
  ])('saves valid whole number %s under weatherSupplementPercent', async (typed, numeric) => {
    renderPage('en')
    fireEvent.change(box('weatherSupplementPercent'), { target: { value: typed } })
    expect(errorUnder('weatherSupplementPercent')).toBeNull()
    expect(barBlockers()).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: SAVE.en }))
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ weatherSupplementPercent: numeric }))
  })

  it('saves 0 when changed back from 20 (AC-1, AC-5)', async () => {
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: { ...saved, weatherSupplementPercent: 20 },
      isLoading: false,
      isFetching: false,
    })
    renderPage('en')
    fireEvent.change(box('weatherSupplementPercent'), { target: { value: '0' } })
    expect(errorUnder('weatherSupplementPercent')).toBeNull()
    expect(barBlockers()).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: SAVE.en }))
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ weatherSupplementPercent: 0 }))
  })
})
