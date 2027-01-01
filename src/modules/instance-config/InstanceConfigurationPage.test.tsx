import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { useGetSettingChangesQuery } from '../../api/reviewRequestApi'

// Mock react-markdown for Jest, ensuring markdown headings render through component overrides
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({
    children,
    components,
  }: {
    children?: string | React.ReactNode
    components?: Record<string, React.ComponentType<any>>
  }) => {
    if (typeof children === 'string' && components) {
      const lines = children.split('\n')
      return (
        <div data-testid="markdown-preview">
          {lines.map((line, idx) => {
            if (line.startsWith('# ')) {
              const H1Comp = components.h1 || 'h1'
              return <H1Comp key={idx}>{line.slice(2)}</H1Comp>
            }
            if (line.startsWith('## ')) {
              const H2Comp = components.h2 || 'h2'
              return <H2Comp key={idx}>{line.slice(3)}</H2Comp>
            }
            return <p key={idx}>{line}</p>
          })}
        </div>
      )
    }
    return <div>{children}</div>
  },
}))

// Mock DefaultLayout to avoid requiring Redux store wrapper in page tests
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

// The page listens to the router's events to know which section is open (spec 0102)
jest.mock('next/router', () => {
  // One object for every call: the page's effect depends on it.
  const router = { events: { on: jest.fn(), off: jest.fn() } }
  return { useRouter: () => router }
})

// Mock the Leaflet map component directly so next/dynamic still loads MarkdownPreview in tests
jest.mock('@/components/Map', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-map">Map</div>,
}))

// Mock toast system to inspect success and error feedback
const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

// Mock RTK Query configApi endpoints
jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigOptionsQuery: jest.fn(),
  useGetInstanceConfigQuery: jest.fn(),
  useSetInstanceConfigMutation: jest.fn(),
}))

jest.mock('../../api/removalRequestApi', () => ({
  useGetRemovalReasonsQuery: jest.fn().mockReturnValue({
    data: [],
    isLoading: false,
    isError: false,
  }),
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

// One section of the page by its id (spec 0102: the id is the address, the element carries data-section)
const sectionNamed = (id: string) => document.querySelector<HTMLElement>(`[data-section="${id}"]`) as HTMLElement

// The save bar's live region: the loading boxes are a status too, but only this one is read and not seen
const barLiveRegion = () => {
  const regions = screen.getAllByRole('status').filter((element) => element.classList.contains('sr-only'))
  expect(regions).toHaveLength(1)
  return regions[0] as HTMLElement
}

const mockUseGetInstanceConfigOptionsQuery = useGetInstanceConfigOptionsQuery as jest.Mock
const mockUseGetInstanceConfigQuery = useGetInstanceConfigQuery as jest.Mock
const mockUseSetInstanceConfigMutation = useSetInstanceConfigMutation as jest.Mock

const mockOptionsData = {
  courierMatcherType: ['NEAREST_COURIER', 'COURIER_SENIORITY', 'STATIC'],
  quoteCalculationType: ['BY_DISTANCE'],
  geoCalculationType: ['HAVERSINE'],
  deliveryDurationCalculationType: ['SIMPLE'],
  courierCompensationCalculationType: ['FROM_QUOTE_FROM'],
  defaultDietaryRestrictions: ['NONE', 'VEGAN', 'VEGETARIAN'],
  distanceUnit: ['KILOMETERS'],
  currency: ['EUR'],
}

const baseMockConfigData = {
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
  offerTimingEnabled: false,
  offerLeadMinutes: 3,
  offerTimingCandidates: 5,
  waitPayEnabled: false,
  waitPayFreeMinutes: 5,
  waitPayCentsPerMinute: 10,
  waitLimitMinutes: 10,
  returnTripPayPercent: 100,
  savedCustomerRetentionMonths: 12,
  reassignmentPayoutPolicies: { DEFAULT: 50 },
  reassignmentPayoutDefaultPolicy: 'DEFAULT',
  // Row 390: every policy on the menu needs both names before the menu can be saved.
  reassignmentPayoutPolicyNames: { DEFAULT: { el: 'Βασική', en: 'Basic' } },
  details: {
    name: 'Volos Co-op Courier',
    link: 'https://volos.courier.coop',
    websocketLink: 'wss://volos.courier.coop/ws',
    imageUrl: 'https://volos.courier.coop/logo.png',
    rulesContent: '# Courier rules\nAlways wear a helmet.',
    descriptionContent: '# About the co-op\nWorker owned courier platform.',
    termsOfServiceContent: '# Terms of Service\nFair terms.',
    privacyPolicyContent: '# Privacy Policy\nData is protected.',
    region: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [22.88, 39.33],
                [23.02, 39.33],
                [23.02, 39.41],
                [22.88, 39.41],
                [22.88, 39.33],
              ],
            ],
          },
          properties: {},
        },
      ],
    },
  },
}

const NUMERIC_SETTINGS = [
  { key: 'quoteBaseFee', id: 'quoteBaseFee', label: 'Base fee' },
  { key: 'quoteRatePerDistanceUnit', id: 'quoteRatePerDistanceUnit', label: 'Rate per km' },
  { key: 'feePercentageAmount', id: 'feePercentageAmount', label: 'Co-op fee (%)' },
  { key: 'maxAssignmentDistance', id: 'maxAssignmentDistance', label: 'Furthest courier to offer' },
  { key: 'maxDriftDistance', id: 'maxDriftDistance', label: 'Max drift distance' },
  { key: 'quoteExpirationMinutes', id: 'quoteExpirationMinutes', label: 'Quote stays valid for' },
  { key: 'defaultCourierPayRate', id: 'defaultCourierPayRate', label: 'Default courier pay rate' },
  { key: 'defaultMaxWorkingHours', id: 'defaultMaxWorkingHours', label: 'Default max working hours' },
  { key: 'offerExpirySeconds', id: 'offerExpirySeconds', label: 'Seconds before an unanswered offer ends' },
  { key: 'noCourierRetrySeconds', id: 'noCourierRetrySeconds', label: 'Seconds between retries when no rider is free' },
  { key: 'offerLeadMinutes', id: 'offerLeadMinutes', label: 'Lead time before an offer (minutes)' },
  { key: 'offerTimingCandidates', id: 'offerTimingCandidates', label: 'Riders compared by road time' },
  { key: 'waitPayFreeMinutes', id: 'waitPayFreeMinutes', label: 'Free minutes after the promised time' },
  { key: 'waitPayCentsPerMinute', id: 'waitPayCentsPerMinute', label: 'Delay pay per minute (cents)' },
  { key: 'waitLimitMinutes', id: 'waitLimitMinutes', label: 'Minutes before a rider can leave' },
  { key: 'savedCustomerRetentionMonths', id: 'savedCustomerRetentionMonths', label: 'Saved customer retention (months)' },
  { key: 'returnTripPayPercent', id: 'returnTripPayPercent', label: 'Return trip pay (%)' },
] as const

// Row 252: the settings among NUMERIC_SETTINGS whose 0 the backend refuses (NUMERIC_SETTING_RULES' whyZeroIsRefused).
const ZERO_REFUSED = [
  'maxAssignmentDistance',
  'quoteExpirationMinutes',
  'defaultMaxWorkingHours',
  'offerExpirySeconds',
  'noCourierRetrySeconds',
  'offerTimingCandidates',
  'waitLimitMinutes',
  'savedCustomerRetentionMonths',
] as const

describe('InstanceConfigurationPage (Co-op settings redesign, spec 0010, row 87)', () => {
  const mockSetInstanceConfig = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseGetInstanceConfigOptionsQuery.mockReturnValue({
      data: mockOptionsData,
      isLoading: false,
    })
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: baseMockConfigData,
      isLoading: false,
    })
    mockUseSetInstanceConfigMutation.mockReturnValue([
      mockSetInstanceConfig,
      { isLoading: false },
    ])
  })

  // ---------------------------------------------------------------------------
  // Page structure, navigation, menu, invariants (AC-1, AC-7, AC-8, AC-10)
  // ---------------------------------------------------------------------------
  describe('Page header, menu and invariants (AC-1, AC-7, AC-8)', () => {
    it('renders page titled "Co-op settings" in an h1', () => {
      render(<InstanceConfigurationPage />)
      const h1 = screen.getByRole('heading', { level: 1 })
      expect(h1).toHaveTextContent('Co-op settings')
    })

    it('lists seventeen menu links in exact order, each to its section address (spec 0102 AC-1; Shifts added by spec 0026, Restaurant delays added by spec 0033, Removal reasons added by spec 0035, Time worked added by spec 0040, Review requests and Change history added by spec 0038, Box added by spec 0043, Fairness added by spec 0044, Two orders added by spec 0048, Privacy added by spec 0078)', () => {
      render(<InstanceConfigurationPage />)
      const nav = screen.getByRole('navigation', { name: /Settings sections/i })
      const links = nav.querySelectorAll('a')

      const expectedSections = [
        { title: 'Pricing', href: '#pricing' },
        { title: 'Matching', href: '#matching' },
        { title: 'Box', href: '#box' },
        { title: 'Fairness', href: '#fairness' },
        { title: 'Offers', href: '#offers' },
        { title: 'Two orders', href: '#two-orders' },
        { title: 'Rider pay', href: '#rider-pay' },
        { title: 'Removal reasons', href: '#removal-reasons' },
        { title: 'Restaurant delays', href: '#restaurant-delays' },
        { title: 'Shifts', href: '#shifts' },
        { title: 'Time worked', href: '#time-worked' },
        { title: 'Review requests', href: '#review-requests' },
        { title: 'Service area', href: '#service-area' },
        { title: 'Instance', href: '#instance' },
        { title: 'Privacy', href: '#privacy' },
        { title: 'Public pages', href: '#public-pages' },
        { title: 'Change history', href: '#change-history' },
      ]

      expect(links).toHaveLength(expectedSections.length)
      expectedSections.forEach((section, index) => {
        expect(links[index]?.textContent).toBe(section.title)
        expect(links[index]?.getAttribute('href')).toBe(section.href)
      })
    })

    it('contains no "Recommended" copy and renders honest matcher copy (AC-7)', () => {
      const { container } = render(<InstanceConfigurationPage />)

      // No option anywhere is marked "Recommended"
      expect(container.textContent).not.toContain('Recommended')

      // Honest matching card copy
      expect(screen.getByText('Nearest free courier')).toBeInTheDocument()
      expect(screen.getByText('The closest rider who is free.')).toBeInTheDocument()
      expect(screen.getByText('Most senior courier')).toBeInTheDocument()
      expect(screen.getByText('Members who joined first are offered first.')).toBeInTheDocument()
      expect(screen.getByText('Fixed test courier')).toBeInTheDocument()
      expect(
        screen.getByText(
          'Every delivery is offered to one test rider set in the code, free or not. Testing only.'
        )
      ).toBeInTheDocument()
    })

    it('locks the URL input box when a link was previously saved in instance details', () => {
      render(<InstanceConfigurationPage />)
      const urlInput = document.getElementById('link') as HTMLInputElement
      expect(urlInput).toBeDisabled()
    })
  })

  // ---------------------------------------------------------------------------
  // Zero-valid settings & cleared boxes (row 49 & row 56, AC-4)
  // ---------------------------------------------------------------------------
  describe('Zero-valid settings & cleared boxes (row 49, row 56, AC-4)', () => {
    it('NUMERIC_SETTINGS includes offerLeadMinutes, offerTimingCandidates, and restaurant delay settings (spec 0033)', () => {
      const keys = NUMERIC_SETTINGS.map((s) => s.key)
      expect(keys).toContain('offerLeadMinutes')
      expect(keys).toContain('offerTimingCandidates')
      expect(keys).toContain('waitPayFreeMinutes')
      expect(keys).toContain('waitPayCentsPerMinute')
      expect(keys).toContain('waitLimitMinutes')
    })

    describe.each(NUMERIC_SETTINGS)('numeric setting: $key ($label)', ({ key, id, label }) => {
      it(`renders "0" when API returns ${key} as 0`, () => {
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...baseMockConfigData,
            [key]: 0,
          },
          isLoading: false,
        })

        render(<InstanceConfigurationPage />)
        const input = document.getElementById(id) as HTMLInputElement
        expect(input.value).toBe('0')
      })

      // Row 252: a setting the backend refuses 0 for (whyZeroIsRefused) is refused on the page, before saving.
      const zeroRefused = (ZERO_REFUSED as readonly string[]).includes(key)

      // The other settings take 0 as a real value.
      const itZeroValid = zeroRefused ? it.skip : it
      const itZeroRefused = zeroRefused ? it : it.skip

      itZeroValid(`setting box to 0 is a change and Save sends 0 (row 49)`, async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)
        const input = document.getElementById(id) as HTMLInputElement

        // Change from loaded positive value to 0
        fireEvent.change(input, { target: { value: '0' } })

        // Save bar appears with change
        expect(screen.getByTestId('save-bar')).toBeInTheDocument()
        // Spec 0098 (AC-18): its negative margins cancel the frame's padding, so it spans the content and ends at its foot.
        expect(screen.getByTestId('save-bar')).toHaveClass('-mx-4', 'lg:-mx-8', '-mb-12', 'sticky', 'bottom-0')
        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).not.toBeDisabled()

        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            [key]: 0,
          })
        })
      })

      itZeroRefused(`setting box to 0 is refused before saving, saying why (row 252)`, () => {
        render(<InstanceConfigurationPage />)
        const input = document.getElementById(id) as HTMLInputElement
        fireEvent.change(input, { target: { value: '0' } })

        const blockersContainer = document.getElementById('save-all-blockers')
        expect(blockersContainer?.textContent).toContain(`${label} cannot be 0: `)
        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      })

      it(`clearing box is a blocker and is never sent (row 56)`, () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)
        const input = document.getElementById(id) as HTMLInputElement

        // Clear box
        fireEvent.change(input, { target: { value: '' } })

        // Save bar shows blocker
        expect(screen.getByTestId('save-bar')).toBeInTheDocument()
        const blockersContainer = document.getElementById('save-all-blockers')
        expect(blockersContainer).not.toBeNull()

        // Either "<Label> is empty" or cents validation message. Row 252: the per km rate is a number box
        // that takes fractions, so an empty one says "is empty"; only the base fee keeps the cents message.
        const isCents = key === 'quoteBaseFee'
        if (isCents) {
          expect(blockersContainer?.textContent).toContain(`${label}: enter a whole number of cents, zero or more`)
        } else {
          expect(blockersContainer?.textContent).toContain(`${label} is empty`)
        }

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')

        // Clicking disabled button never calls mutation
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Refused save reporting (row 50, AC-5)
  // ---------------------------------------------------------------------------
  describe('Refused save reporting (row 50, AC-5)', () => {
    it('shows server reason in destructive toast and keeps changes in the bar', async () => {
      const serverErrorMessage = 'maxAssignmentDistance must be 50 or less'
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () => Promise.reject({ statusCode: 400, message: serverErrorMessage }),
      })

      render(<InstanceConfigurationPage />)
      const input = document.getElementById('maxAssignmentDistance') as HTMLInputElement

      fireEvent.change(input, { target: { value: '60' } })

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      fireEvent.click(saveButton)

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Not saved',
            description: serverErrorMessage,
            variant: 'destructive',
          })
        )
      })

      // Every change stays in the bar after refusal
      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByText('Furthest courier to offer')).toBeInTheDocument()
      expect(within(saveBar).getByText(/60/)).toBeInTheDocument()
    })

    it('refuses offerSkipMinutes 0 before saving, saying why (row 144, row 252)', () => {
      render(<InstanceConfigurationPage />)
      const input = document.getElementById('offerSkipMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '0' } })

      // Row 252: the page refuses it before saving, under the box and in the bar, in the backend's words.
      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Skip time after a rider leaves an order, in minutes cannot be 0: a rider who declined an offer could be offered the same delivery again at once')
      const field = input.closest('[data-slot="field"]') as HTMLElement
      expect(field.querySelector('[data-slot="field-error"]')?.textContent).toBe('Skip time after a rider leaves an order, in minutes cannot be 0: a rider who declined an offer could be offered the same delivery again at once')
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // SaveBar behavior, Discard, and Partial Payloads (AC-3, AC-4, AC-5, AC-12)
  // ---------------------------------------------------------------------------
  describe('SaveBar, Discard, and Partial Updates (AC-3, AC-4, AC-5, AC-12)', () => {
    it('SaveBar is hidden when there are no changes', () => {
      render(<InstanceConfigurationPage />)
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })

    it('editing a box shows it in the bar, and Discard restores the value and hides bar', () => {
      render(<InstanceConfigurationPage />)
      const baseFeeInput = document.getElementById('quoteBaseFee') as HTMLInputElement

      fireEvent.change(baseFeeInput, { target: { value: '250' } })
      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByText('Base fee')).toBeInTheDocument()

      const discardButton = screen.getByRole('button', { name: /discard/i })
      fireEvent.click(discardButton)

      expect(baseFeeInput.value).toBe('200')
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })

    it('Save sends only changed keys through mutation and displays success words (AC-4, AC-5, AC-15)', async () => {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () => Promise.resolve({}),
      })

      render(<InstanceConfigurationPage />)
      const baseFeeInput = document.getElementById('quoteBaseFee') as HTMLInputElement

      fireEvent.change(baseFeeInput, { target: { value: '250' } })
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      fireEvent.click(saveButton)

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({
          quoteBaseFee: 250,
        })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description: expect.stringContaining(
              'Saved: Base fee. Pricing applies to the next quote; deliveries already quoted keep their price.'
            ),
          })
        )
      })
    })

    it('sends whole details object with saved metadata preserved when an instance detail changes', async () => {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () => Promise.resolve({}),
      })

      render(<InstanceConfigurationPage />)
      const nameInput = document.getElementById('instanceName') as HTMLInputElement

      fireEvent.change(nameInput, { target: { value: 'Volos Delivery Workers' } })
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      fireEvent.click(saveButton)

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
        const sentPayload = mockSetInstanceConfig.mock.calls[0][0]
        expect(sentPayload).toHaveProperty('details')
        expect(sentPayload.details.name).toBe('Volos Delivery Workers')
        // Preserves existing details like public page contents and links
        expect(sentPayload.details.rulesContent).toBe('# Courier rules\nAlways wear a helmet.')
        expect(sentPayload.details.privacyPolicyUrl).toBe('https://volos.courier.coop/privacy-policy')
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Blocker tests and save-all-blockers ID (row 55, AC-14)
  // ---------------------------------------------------------------------------
  describe('Blocker validations and save-all-blockers ID (row 55, AC-14)', () => {
    it('blocks save and names invalid URL in save-all-blockers when websocketLink is invalid', () => {
      render(<InstanceConfigurationPage />)
      const wsInput = document.getElementById('websocketLink') as HTMLInputElement

      fireEvent.change(wsInput, { target: { value: 'invalid-ws-url' } })

      const blockersElement = document.getElementById('save-all-blockers')
      expect(blockersElement).not.toBeNull()
      expect(blockersElement?.textContent).toContain('Websocket URL is not a valid URL')

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')
    })

    it('blocks save when name is changed to empty', () => {
      render(<InstanceConfigurationPage />)
      const nameInput = document.getElementById('instanceName') as HTMLInputElement

      fireEvent.change(nameInput, { target: { value: '' } })

      const blockersElement = document.getElementById('save-all-blockers')
      expect(blockersElement?.textContent).toContain('Name is empty')
    })

    it('blocks save when dietary restrictions has nothing selected', () => {
      render(<InstanceConfigurationPage />)
      const select = document.getElementById('defaultDietaryRestrictions') as HTMLSelectElement

      // Deselect all options
      const options = select.querySelectorAll('option')
      options.forEach((opt) => {
        opt.selected = false
      })
      fireEvent.change(select)

      const blockersElement = document.getElementById('save-all-blockers')
      expect(blockersElement?.textContent).toContain('Default dietary restrictions has nothing selected')
    })
  })

  // ---------------------------------------------------------------------------
  // Loading state before settings arrive (AC-13)
  // ---------------------------------------------------------------------------
  describe('Before settings load (AC-13)', () => {
    it('before the settings arrive there is no field to type in, the loading is said once, and no change is counted (spec 0102, AC-15)', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
      })

      const { container } = render(<InstanceConfigurationPage />)

      expect(container.querySelectorAll('input, select, textarea, [role="switch"], [role="radio"]')).toHaveLength(0)
      expect(screen.getAllByText('Loading the settings.')).toHaveLength(1)
      expect(screen.getByRole('navigation', { name: 'Settings sections' })).toBeInTheDocument()
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })

    it('a switch the server sent no value for is disabled and says "Not loaded yet", and is not counted as a change', () => {
      const {
        offerExpiryEnabled: _expiry,
        offerTimingEnabled: _timing,
        waitPayEnabled: _wait,
        ...withoutSwitches
      } = baseMockConfigData
      mockUseGetInstanceConfigQuery.mockReturnValue({ data: withoutSwitches, isLoading: false })

      render(<InstanceConfigurationPage />)

      // Six switches: Offer expiry, Timed offers (spec 0031), Shifts (spec 0026), Delay pay (spec 0033), Stacking and Add-ons (spec 0048).
      expect(screen.getAllByText('Not loaded yet')).toHaveLength(6)
      for (const id of [
        'offerExpiryEnabled',
        'offerTimingEnabled',
        'shiftsEnabled',
        'waitPayEnabled',
        'stackingEnabled',
        'addOnOffersEnabled',
      ]) {
        expect(document.getElementById(id)).toBeDisabled()
      }
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })
  })

  // ---------------------------------------------------------------------------
  // Independent editors: Reassignment payout policies & Public pages (AC-8)
  // ---------------------------------------------------------------------------
  describe('Independent editors keep their own Save and bypass SaveBar (AC-8)', () => {
    it('reassignment payout policy editor has its own Save and does not appear in SaveBar', async () => {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () => Promise.resolve({}),
      })

      render(<InstanceConfigurationPage />)

      // The policy editor has its own Save button
      const policySaveButton = screen.getByRole('button', { name: /save payout policies/i })
      expect(policySaveButton).toBeInTheDocument()

      fireEvent.click(policySaveButton)

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({
          reassignmentPayoutPolicies: { DEFAULT: 50 },
          reassignmentPayoutPolicyNames: { DEFAULT: { el: 'Βασική', en: 'Basic' } },
          reassignmentPayoutDefaultPolicy: 'DEFAULT',
        })
      })

      // SaveBar remains hidden
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })

    it('public pages open in their own editor with separate Save and do not appear in SaveBar', async () => {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () => Promise.resolve({}),
      })

      render(<InstanceConfigurationPage />)

      // Open Rules editor
      const editButton = screen.getByRole('button', { name: /Edit Courier rules/i })
      fireEvent.click(editButton)

      expect(await screen.findByRole('heading', { level: 2, name: 'Courier rules' })).toBeInTheDocument()
      expect(screen.queryByTestId('save-bar')).toBeNull()

      const savePageButton = screen.getByRole('button', { name: /^Save$/i })
      fireEvent.click(savePageButton)

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith(
          expect.objectContaining({
            details: expect.objectContaining({
              rulesContent: expect.any(String),
            }),
          })
        )
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Markdown heading rendering & single h1 invariant (row 86 review fix 4df8ba6)
  // ---------------------------------------------------------------------------
  describe('Markdown heading rendering and single h1 invariant (row 86 review fix 4df8ba6)', () => {
    it('renders a markdown "# Title" as an h2, preserving exactly one h1 on the page', async () => {
      render(<InstanceConfigurationPage />)

      // Initial view shows exactly one <h1> rendered by PageHeader
      const initialH1s = screen.getAllByRole('heading', { level: 1 })
      expect(initialH1s).toHaveLength(1)
      expect(initialH1s[0]).toHaveTextContent('Co-op settings')

      // Switch to editing rules view
      const editButton = screen.getByRole('button', { name: /Edit Courier rules/i })
      fireEvent.click(editButton)

      // Enter a top-level markdown heading in the rules editor textarea
      const textarea = screen.getByRole('textbox', { name: 'Content (Markdown)' })
      fireEvent.change(textarea, {
        target: { value: '# Volos Delivery Rules\n## Subheading' },
      })

      // The markdown heading "# Volos Delivery Rules" must render as an <h2> (preview loads dynamically)
      const rulesHeading = await screen.findByRole('heading', {
        level: 2,
        name: 'Volos Delivery Rules',
      })
      expect(rulesHeading).toBeInTheDocument()
      expect(rulesHeading.tagName).toBe('H2')

      // The entire page maintains exactly one <h1> ("Co-op settings")
      const pageH1s = screen.getAllByRole('heading', { level: 1 })
      expect(pageH1s).toHaveLength(1)
      expect(pageH1s[0]).toHaveTextContent('Co-op settings')
    })
  })

  // ---------------------------------------------------------------------------
  // Review fixes (row 87 review rulings)
  // ---------------------------------------------------------------------------
  describe('Review fixes (row 87 review rulings)', () => {
    // Fix 1: The major: pending bar change survives refetch; empties after save when refetched data equals edit
    it('pending bar change survives a refetch (e.g. after payout policy save), and empties after bar save when refetched data equals the edit (fix 1)', async () => {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () => Promise.resolve({}),
      })

      const { rerender } = render(<InstanceConfigurationPage />)

      // Type an edit in a bar-covered field: base fee from 200 to 250
      const baseFeeInput = document.getElementById('quoteBaseFee') as HTMLInputElement
      fireEvent.change(baseFeeInput, { target: { value: '250' } })

      // SaveBar appears and lists the change
      const saveBar = screen.getByTestId('save-bar')
      expect(saveBar).toBeInTheDocument()
      expect(within(saveBar).getByText('Base fee')).toBeInTheDocument()
      expect(baseFeeInput.value).toBe('250')

      // Simulate a refetch (e.g. after payout policy save or tag invalidation)
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          reassignmentPayoutPolicies: { DEFAULT: 60 },
        },
        isLoading: false,
      })
      rerender(<InstanceConfigurationPage />)

      // The box keeps the edit and the bar still lists it!
      expect(baseFeeInput.value).toBe('250')
      const saveBarAfterRefetch = screen.getByTestId('save-bar')
      expect(saveBarAfterRefetch).toBeInTheDocument()
      expect(within(saveBarAfterRefetch).getByText('Base fee')).toBeInTheDocument()

      // Save the change via SaveBar
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      fireEvent.click(saveButton)

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({
          quoteBaseFee: 250,
        })
      })

      // Once the refetched settings equal the edit (quoteBaseFee is now 250), the bar empties
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          quoteBaseFee: 250,
        },
        isLoading: false,
      })
      rerender(<InstanceConfigurationPage />)

      expect(baseFeeInput.value).toBe('250')
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })

    // Fix 2: Save is off (and shows Saving…) while query is fetching again
    it('disables Save and shows "Saving…" while the settings query is refetching (isFetching: true) (fix 2)', () => {
      const { rerender } = render(<InstanceConfigurationPage />)

      // Edit a field so SaveBar appears
      const baseFeeInput = document.getElementById('quoteBaseFee') as HTMLInputElement
      fireEvent.change(baseFeeInput, { target: { value: '250' } })

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).not.toBeDisabled()

      // Simulate settings query refetching in the background
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: baseMockConfigData,
        isLoading: false,
        isFetching: true,
      })
      rerender(<InstanceConfigurationPage />)

      // Save button is disabled and shows "Saving…"
      const savingButton = screen.getByRole('button', { name: /saving…/i })
      expect(savingButton).toBeDisabled()

      // Clicking it does not call mutation
      fireEvent.click(savingButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    // Fix 3: No full bar flash: on first render with data, no change is listed
    it('renders no pending changes and mounts no save bar on initial render with data (no full bar flash) (fix 3)', () => {
      render(<InstanceConfigurationPage />)

      // No save bar rendered
      expect(screen.queryByTestId('save-bar')).toBeNull()
      expect(screen.queryByText(/unsaved change/i)).toBeNull()

      // Live region is present and empty
      const liveRegion = barLiveRegion()
      expect(liveRegion).toBeInTheDocument()
      expect(liveRegion).toHaveTextContent('')
    })

    it('shows a boxDefaultSize change as "Medium → Large" in words in SaveBar (spec 0043, review fix)', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          boxDefaultSize: 'MEDIUM',
        },
        isLoading: false,
      })

      render(<InstanceConfigurationPage />)

      const select = document.getElementById('boxDefaultSize') as HTMLSelectElement
      expect(select).toBeInTheDocument()
      expect(select.value).toBe('MEDIUM')

      fireEvent.change(select, { target: { value: 'LARGE' } })

      const saveBar = screen.getByTestId('save-bar')
      expect(saveBar).toBeInTheDocument()
      expect(within(saveBar).getByText('Size of an order sent with none')).toBeInTheDocument()
      const item = within(saveBar).getByRole('listitem')
      expect(item).toHaveTextContent(/Size of an order sent with none.*Medium.*→.*Large/)
      expect(item).not.toHaveTextContent('MEDIUM')
      expect(item).not.toHaveTextContent('LARGE')
    })

    // Fix 4: Live region is in page even with no change, and announces blockers when there are some
    it('live region is in the page even with no change, and announces blockers when there are some (fix 4)', () => {
      render(<InstanceConfigurationPage />)

      // Initially no change, live region is present and empty
      const liveRegion = barLiveRegion()
      expect(liveRegion).toBeInTheDocument()
      expect(liveRegion).toHaveTextContent('')

      // Clear quoteBaseFee to create a blocker
      const baseFeeInput = document.getElementById('quoteBaseFee') as HTMLInputElement
      fireEvent.change(baseFeeInput, { target: { value: '' } })

      expect(liveRegion).toHaveTextContent(
        'Save is off until you fix: Base fee: enter a whole number of cents, zero or more'
      )
    })

    // Fix 5: Rate label reads "Rate per km" or "Rate per mile" in box and bar
    it('rate reads "Rate per km" by default and "Rate per mile" when distance unit is MILES, in box and bar alike (fix 5)', () => {
      const { rerender } = render(<InstanceConfigurationPage />)

      // With default KILOMETERS, input label is "Rate per km (cents)"
      expect(screen.getByLabelText(/Rate per km \(cents\)/i)).toBeInTheDocument()

      // Change rate to 180
      const rateInput = document.getElementById('quoteRatePerDistanceUnit') as HTMLInputElement
      fireEvent.change(rateInput, { target: { value: '180' } })
      expect(screen.getByTestId('save-bar')).toBeInTheDocument()
      expect(screen.getByText('Rate per km')).toBeInTheDocument()

      // Now switch distanceUnit to MILES
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          distanceUnit: 'MILES',
        },
        isLoading: false,
      })
      rerender(<InstanceConfigurationPage />)

      // Input label is now "Rate per mile (cents)" and bar says "Rate per mile"
      expect(screen.getByLabelText(/Rate per mile \(cents\)/i)).toBeInTheDocument()
      expect(screen.getByText('Rate per mile')).toBeInTheDocument()
    })

    // Scope row 107: maxDriftDistance label follows distanceUnit and help text explains limit
    describe('maxDriftDistance label and help text (scope row 107)', () => {
      it("with distance unit KILOMETERS the field's label contains km and not metres", () => {
        // Setup: instance config with distanceUnit set to KILOMETERS
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...baseMockConfigData,
            distanceUnit: 'KILOMETERS',
          },
          isLoading: false,
        })

        render(<InstanceConfigurationPage />)

        const kmInput = screen.getByLabelText(/Max drift distance \(km\)/i)
        expect(kmInput).toBeInTheDocument()
        expect(screen.queryByLabelText(/Max drift distance.*metres/i)).toBeNull()

        const label = document.querySelector('label[for="maxDriftDistance"]')
        expect(label?.textContent).toContain('km')
        expect(label?.textContent?.toLowerCase()).not.toContain('metres')
        expect(label?.textContent?.toLowerCase()).not.toContain('meters')
      })

      it('with MILES it contains mile', () => {
        // Setup: instance config with distanceUnit set to MILES
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...baseMockConfigData,
            distanceUnit: 'MILES',
          },
          isLoading: false,
        })

        render(<InstanceConfigurationPage />)

        const mileInput = screen.getByLabelText(/Max drift distance \(mile\)/i)
        expect(mileInput).toBeInTheDocument()

        const label = document.querySelector('label[for="maxDriftDistance"]')
        expect(label?.textContent).toContain('mile')
        expect(label?.textContent?.toLowerCase()).not.toContain('metres')
        expect(label?.textContent?.toLowerCase()).not.toContain('meters')
        expect(label?.textContent).not.toContain('km')
      })

      it('the help text mentions where the delivery was quoted', () => {
        // Setup: instance config loaded
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...baseMockConfigData,
            distanceUnit: 'KILOMETERS',
          },
          isLoading: false,
        })

        render(<InstanceConfigurationPage />)

        const description = screen.getByText(/where (?:it|the delivery) was quoted/i)
        expect(description).toBeInTheDocument()
        expect(description.textContent).toMatch(/delivery/i)
        expect(description.textContent).toMatch(/pickup or drop off/i)
        expect(description.textContent).toBe(
          // Row 252: the help now ends with the setting's range.
          "How far a delivery's pickup or drop off may be from where it was quoted. Allowed: 0 or more."
        )
      })
    })

    // Fix 6: Select whose value is '' shows "Not set" option and nothing else selected
    it('a select whose value is "" shows a "Not set" option and nothing else selected (fix 6)', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          currency: null,
        },
        isLoading: false,
      })

      render(<InstanceConfigurationPage />)

      const currencySelect = document.getElementById('currency') as HTMLSelectElement
      expect(currencySelect.value).toBe('')

      const notSetOption = currencySelect.querySelector('option[value=""]') as HTMLOptionElement
      expect(notSetOption).not.toBeNull()
      expect(notSetOption.textContent).toBe('Not set')
      expect(notSetOption.disabled).toBe(true)
      expect(notSetOption.selected).toBe(true)
    })

    // Fix 7: Bad URL shows "<Label> is not a valid URL" under box and in bar
    it('a bad URL shows "<Label> is not a valid URL" under the box and in the bar (fix 7)', () => {
      render(<InstanceConfigurationPage />)

      const wsInput = document.getElementById('websocketLink') as HTMLInputElement
      fireEvent.change(wsInput, { target: { value: 'bad-ws-url' } })

      // Under the box (via FieldError)
      const errorUnderBox = document.querySelector('[data-slot="field-error"]')
      expect(errorUnderBox).toHaveTextContent('Websocket URL is not a valid URL')

      // In the bar blockers container
      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Websocket URL is not a valid URL')

      // In the live region
      const liveRegion = barLiveRegion()
      expect(liveRegion.textContent).toContain('Websocket URL is not a valid URL')
    })

    // Fix 9: The public pages: each Edit opens editor with saved text and title; Save sends details with saved keys kept and that page's text
    const PUBLIC_PAGES_TO_TEST = [
      {
        view: 'rules',
        key: 'rulesContent',
        title: 'Courier rules',
        savedText: '# Courier rules\nAlways wear a helmet.',
      },
      {
        view: 'description',
        key: 'descriptionContent',
        title: 'About the co-op',
        savedText: '# About the co-op\nWorker owned courier platform.',
      },
      {
        view: 'terms-of-service',
        key: 'termsOfServiceContent',
        title: 'Terms of service',
        savedText: '# Terms of Service\nFair terms.',
      },
      // Spec 0078 (AC-23): the old privacy policy page is gone; the three privacy notices replaced it.
    ] as const

    it('has no Privacy policy page card any more (spec 0078, AC-23)', () => {
      render(<InstanceConfigurationPage />)
      expect(screen.queryByRole('button', { name: /Edit Privacy policy/i })).toBeNull()
      expect(screen.queryByText('Privacy policy')).toBeNull()
    })

    describe.each(PUBLIC_PAGES_TO_TEST)(
      'public page editor and save: $title ($view -> $key) (fix 9)',
      ({ key, title, savedText }) => {
        it(`opens editor with saved text and title, and Save sends details keeping saved keys and updated text`, async () => {
          mockSetInstanceConfig.mockReturnValue({
            unwrap: () => Promise.resolve({}),
          })

          render(<InstanceConfigurationPage />)

          // Click Edit button for this public page
          const editButton = screen.getByRole('button', { name: new RegExp(`Edit ${title}`, 'i') })
          fireEvent.click(editButton)

          // Editor displays page title in heading and saved text in textarea
          expect(screen.getByRole('heading', { level: 3, name: `Editing ${title}` })).toBeInTheDocument()
          const textarea = screen.getByRole('textbox', { name: 'Content (Markdown)' }) as HTMLTextAreaElement
          expect(textarea.value).toBe(savedText)

          // Edit text and save
          const newText = `${savedText}\nUpdated addition.`
          fireEvent.change(textarea, { target: { value: newText } })

          const saveButton = screen.getByRole('button', { name: /^Save$/i })
          fireEvent.click(saveButton)

          await waitFor(() => {
            expect(mockSetInstanceConfig).toHaveBeenCalledWith({
              details: {
                ...baseMockConfigData.details,
                [key]: newText,
              },
            })
          })
        })
      }
    )
  })

  // ---------------------------------------------------------------------------
  // Ported settings (merge commit 2d8ad04, rows 71, 32, 28, 72)
  // ---------------------------------------------------------------------------
  describe('Ported settings on the save bar (rows 71, 32, 28, 72)', () => {
    const configWithPortedSettings = {
      ...baseMockConfigData,
      handBackSeconds: 60,
      cancellationPayoutPolicy: 'FULL_COMPENSATION',
      restaurantHistoryDays: 30,
      sosLocationRetentionDays: 30,
      dispatchPhoneNumber: '+302421012345',
      reassignmentPayoutPolicies: {
        DEFAULT: 50,
        FULL_COMPENSATION: 100,
        HALF_COMPENSATION: 50,
      },
    }

    beforeEach(() => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: configWithPortedSettings,
        isLoading: false,
      })
    })

    // Setting 1: handBackSeconds (spec 0020, row 71)
    describe('handBackSeconds (Offers card, spec 0020)', () => {
      it('loads fetched handBackSeconds into its box and is editable even when offerExpiryEnabled is false', () => {
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...configWithPortedSettings,
            offerExpiryEnabled: false,
            handBackSeconds: 60,
          },
          isLoading: false,
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('handBackSeconds') as HTMLInputElement
        expect(input).toBeInTheDocument()
        expect(input.value).toBe('60')
        expect(input).not.toBeDisabled()
      })

      it('editing handBackSeconds shows in save bar and Save sends ONLY changed key with number and toast sentence', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('handBackSeconds') as HTMLInputElement
        fireEvent.change(input, { target: { value: '45' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('Seconds a rider can hand back an order for free')).toBeInTheDocument()
        expect(within(saveBar).getByText(/60/)).toBeInTheDocument()
        expect(within(saveBar).getByText(/45/)).toBeInTheDocument()

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            handBackSeconds: 45,
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description:
                'Saved: Seconds a rider can hand back an order for free. The hand back applies to the next accept; a running hand back keeps its end.',
            })
          )
        })
      })

      it('saving handBackSeconds as 0 switches it off and sends number 0', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('handBackSeconds') as HTMLInputElement
        fireEvent.change(input, { target: { value: '0' } })

        const saveBar = screen.getByTestId('save-bar')
        const barLine = within(saveBar).getByRole('listitem')
        expect(barLine).toHaveTextContent(/^Seconds a rider can hand back an order for free 60 →\s*(?:changes to )?0$/)

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            handBackSeconds: 0,
          })
        })
      })

      it('emptying handBackSeconds blocks Save', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('handBackSeconds') as HTMLInputElement
        fireEvent.change(input, { target: { value: '' } })

        expect(screen.getByTestId('save-bar')).toBeInTheDocument()
        const blockers = document.getElementById('save-all-blockers')
        expect(blockers?.textContent).toContain('Seconds a rider can hand back an order for free is empty')

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      })
    })

    // Setting 2: cancellationPayoutPolicy (spec 0015, row 32)
    describe('cancellationPayoutPolicy (Rider pay card, spec 0015)', () => {
      // Row 255: the options read the policies in words; their values stay the stored names.
      it('loads fetched policy and words options as Name (N%) from reassignmentPayoutPolicies', () => {
        render(<InstanceConfigurationPage />)

        const select = document.getElementById('cancellationPayoutPolicy') as HTMLSelectElement
        expect(select).toBeInTheDocument()
        expect(select.value).toBe('FULL_COMPENSATION')

        const options = Array.from(select.options).map((opt) => opt.text)
        expect(options).toEqual(
          expect.arrayContaining(['Basic (50%)', 'Full compensation (100%)', 'Half compensation (50%)'])
        )
      })

      it('shows a saved policy no longer on the menu as disabled option "Name (no longer on the menu)" and the box holds it', () => {
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...configWithPortedSettings,
            cancellationPayoutPolicy: 'OLD_RULE',
          },
          isLoading: false,
        })

        render(<InstanceConfigurationPage />)

        const select = document.getElementById('cancellationPayoutPolicy') as HTMLSelectElement
        expect(select.value).toBe('OLD_RULE')

        const oldOption = Array.from(select.options).find((opt) => opt.value === 'OLD_RULE')
        expect(oldOption).toBeDefined()
        expect(oldOption?.text).toBe('Old rule (no longer on the menu)')
        expect(oldOption?.disabled).toBe(true)
      })

      it('changing cancellationPayoutPolicy shows in save bar and Save sends ONLY changed key with toast sentence', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const select = document.getElementById('cancellationPayoutPolicy') as HTMLSelectElement
        fireEvent.change(select, { target: { value: 'HALF_COMPENSATION' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('Pay when a job is cancelled')).toBeInTheDocument()
        // Row 255: the save bar words the policies too, never their codes.
        expect(within(saveBar).getByText(/Full compensation/)).toBeInTheDocument()
        expect(within(saveBar).getByText(/Half compensation/)).toBeInTheDocument()
        expect(within(saveBar).queryByText(/FULL_COMPENSATION|HALF_COMPENSATION/)).toBeNull()

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            cancellationPayoutPolicy: 'HALF_COMPENSATION',
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description:
                'Saved: Pay when a job is cancelled. Cancelled job pay applies to cancellations from now on.',
            })
          )
        })
      })
    })

    // Setting 3: restaurantHistoryDays (spec 0017, row 28)
    describe('restaurantHistoryDays (Instance card, spec 0017)', () => {
      it('loads fetched restaurantHistoryDays into its box', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('restaurantHistoryDays') as HTMLInputElement
        expect(input).toBeInTheDocument()
        expect(input.value).toBe('30')
      })

      it('editing restaurantHistoryDays shows in save bar and Save sends ONLY changed key with number and toast sentence', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('restaurantHistoryDays') as HTMLInputElement
        fireEvent.change(input, { target: { value: '60' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('Restaurant order history (days)')).toBeInTheDocument()
        expect(within(saveBar).getByText(/30/)).toBeInTheDocument()
        expect(within(saveBar).getByText(/60/)).toBeInTheDocument()

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            restaurantHistoryDays: 60,
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description:
                'Saved: Restaurant order history (days). Restaurants see the new order history period at once.',
            })
          )
        })
      })

      it('emptying restaurantHistoryDays blocks Save', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('restaurantHistoryDays') as HTMLInputElement
        fireEvent.change(input, { target: { value: '' } })

        expect(screen.getByTestId('save-bar')).toBeInTheDocument()
        const blockers = document.getElementById('save-all-blockers')
        expect(blockers?.textContent).toContain('Restaurant order history (days) is empty')

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      })
    })

    // Setting 4: dispatchPhoneNumber (scope row 72)
    describe('dispatchPhoneNumber (Instance card, scope row 72)', () => {
      it('loads fetched dispatchPhoneNumber into its box', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('dispatchPhoneNumber') as HTMLInputElement
        expect(input).toBeInTheDocument()
        expect(input.value).toBe('+302421012345')
      })

      it('typing phone with spaces, dashes, dots or brackets over saved stripped number is NOT a pending change', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('dispatchPhoneNumber') as HTMLInputElement
        fireEvent.change(input, { target: { value: '+30 24210 12345' } })

        expect(screen.queryByTestId('save-bar')).toBeNull()

        fireEvent.change(input, { target: { value: '+30-24210-12345' } })
        expect(screen.queryByTestId('save-bar')).toBeNull()

        fireEvent.change(input, { target: { value: '+30 (24210) 12345' } })
        expect(screen.queryByTestId('save-bar')).toBeNull()
      })

      it('editing dispatchPhoneNumber shows in save bar and Save sends ONLY changed phone as typed with toast sentence', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('dispatchPhoneNumber') as HTMLInputElement
        fireEvent.change(input, { target: { value: '+30 24210 99999' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('Dispatch phone number')).toBeInTheDocument()
        expect(within(saveBar).getByText(/\+302421012345/)).toBeInTheDocument()
        expect(within(saveBar).getByText(/\+30 24210 99999/)).toBeInTheDocument()

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            dispatchPhoneNumber: '+30 24210 99999',
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description:
                'Saved: Dispatch phone number. Riders see the Call dispatch button within ten minutes.',
            })
          )
        })
      })

      it('after a save whose refetch returns the stripped number the edit leaves the bar', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        const { rerender } = render(<InstanceConfigurationPage />)

        const input = document.getElementById('dispatchPhoneNumber') as HTMLInputElement
        fireEvent.change(input, { target: { value: '+30 24210 99999' } })

        expect(screen.getByTestId('save-bar')).toBeInTheDocument()

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
        })

        // Refetch returns the stripped number from the backend
        mockUseGetInstanceConfigQuery.mockReturnValue({
          data: {
            ...configWithPortedSettings,
            dispatchPhoneNumber: '+302421099999',
          },
          isLoading: false,
        })

        rerender(<InstanceConfigurationPage />)

        // The edit leaves the bar because comparable('+30 24210 99999') === comparable('+302421099999')
        expect(screen.queryByTestId('save-bar')).toBeNull()
      })

      it('emptying dispatchPhoneNumber is allowed and Save sends empty string with cleared toast sentence', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('dispatchPhoneNumber') as HTMLInputElement
        fireEvent.change(input, { target: { value: '' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('Dispatch phone number')).toBeInTheDocument()
        expect(within(saveBar).getByText(/\+302421012345/)).toBeInTheDocument()
        expect(within(saveBar).getByText(/\(empty\)/)).toBeInTheDocument()

        // Empty phone does NOT block save
        expect(document.getElementById('save-all-blockers')).toBeNull()
        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).not.toBeDisabled()

        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            dispatchPhoneNumber: '',
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description:
                'Saved: Dispatch phone number. Riders no longer see a Call dispatch button.',
            })
          )
        })
      })
    })

    // Setting 5: arrivalRadiusMetres (Matching card, spec 0021, AC-11, row 19)
    describe('arrivalRadiusMetres (Matching card, spec 0021, AC-11)', () => {
      it('loads fetched arrivalRadiusMetres into its box (id arrivalRadiusMetres)', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('arrivalRadiusMetres') as HTMLInputElement
        expect(input).toBeInTheDocument()
        expect(input.value).toBe('50')
        expect(input).not.toBeDisabled()
      })

      it('editing arrivalRadiusMetres shows in save bar as "Arrival radius (metres) 50 → 80" and Save sends ONLY changed key as number with success toast', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('arrivalRadiusMetres') as HTMLInputElement
        fireEvent.change(input, { target: { value: '80' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('Arrival radius (metres)')).toBeInTheDocument()
        const barLine = within(saveBar).getByRole('listitem')
        expect(barLine).toHaveTextContent(/^Arrival radius \(metres\)\s*50\s*→\s*(?:changes to\s*)?80$/)

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            arrivalRadiusMetres: 80,
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description: expect.stringContaining(
                "Saved: Arrival radius (metres). Riders' apps use the new arrival radius within ten minutes."
              ),
            })
          )
        })
      })

      it('0 is a real change sent as number 0', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('arrivalRadiusMetres') as HTMLInputElement
        fireEvent.change(input, { target: { value: '0' } })

        const saveBar = screen.getByTestId('save-bar')
        const barLine = within(saveBar).getByRole('listitem')
        expect(barLine).toHaveTextContent(/^Arrival radius \(metres\)\s*50\s*→\s*(?:changes to\s*)?0$/)

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            arrivalRadiusMetres: 0,
          })
        })
      })

      it('emptying arrivalRadiusMetres blocks Save and is never sent', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('arrivalRadiusMetres') as HTMLInputElement
        fireEvent.change(input, { target: { value: '' } })

        expect(screen.getByTestId('save-bar')).toBeInTheDocument()
        const blockers = document.getElementById('save-all-blockers')
        expect(blockers?.textContent).toContain('Arrival radius (metres) is empty')

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      })

      it('refuses an arrival radius under 20 before saving, naming the off switch (row 252)', () => {
        render(<InstanceConfigurationPage />)
        const input = document.getElementById('arrivalRadiusMetres') as HTMLInputElement
        fireEvent.change(input, { target: { value: '15' } })

        // Row 252: the page refuses it before saving, under the box and in the bar, in the backend's words.
        const blockersContainer = document.getElementById('save-all-blockers')
        expect(blockersContainer?.textContent).toContain('Arrival radius (metres) must be 20 or more, or 0 to switch arrival detection off')
        const field = input.closest('[data-slot="field"]') as HTMLElement
        expect(field.querySelector('[data-slot="field-error"]')?.textContent).toBe('Arrival radius (metres) must be 20 or more, or 0 to switch arrival detection off')
        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
        expect(mockToast).not.toHaveBeenCalled()
      })
    })

    // Setting 6: sosLocationRetentionDays (Instance card, spec 0022, AC-11, row 73)
    describe('sosLocationRetentionDays (Instance card, spec 0022, AC-11)', () => {
      it('loads fetched sosLocationRetentionDays into its box and binds NumberField min 1 max 365', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('sosLocationRetentionDays') as HTMLInputElement
        expect(input).toBeInTheDocument()
        expect(input.value).toBe('30')
        expect(input.getAttribute('min')).toBe('1')
        expect(input.getAttribute('max')).toBe('365')
      })

      it('editing sosLocationRetentionDays shows in save bar and Save sends ONLY changed key with number and toast sentence', async () => {
        mockSetInstanceConfig.mockReturnValue({
          unwrap: () => Promise.resolve({}),
        })

        render(<InstanceConfigurationPage />)

        const input = document.getElementById('sosLocationRetentionDays') as HTMLInputElement
        fireEvent.change(input, { target: { value: '14' } })

        const saveBar = screen.getByTestId('save-bar')
        expect(within(saveBar).getByText('SOS location kept for (days)')).toBeInTheDocument()
        expect(within(saveBar).getByText(/30/)).toBeInTheDocument()
        expect(within(saveBar).getByText(/14/)).toBeInTheDocument()

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        fireEvent.click(saveButton)

        await waitFor(() => {
          expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
          expect(mockSetInstanceConfig).toHaveBeenCalledWith({
            sosLocationRetentionDays: 14,
          })
          expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
              title: 'Saved',
              description:
                'Saved: SOS location kept for (days). The daily job deletes SOS positions under the new period from its next run.',
            })
          )
        })
      })

      it('emptying sosLocationRetentionDays blocks Save and is never sent', () => {
        render(<InstanceConfigurationPage />)

        const input = document.getElementById('sosLocationRetentionDays') as HTMLInputElement
        fireEvent.change(input, { target: { value: '' } })

        expect(screen.getByTestId('save-bar')).toBeInTheDocument()
        const blockers = document.getElementById('save-all-blockers')
        expect(blockers?.textContent).toContain('SOS location kept for (days) is empty')

        const saveButton = screen.getByRole('button', { name: /save changes/i })
        expect(saveButton).toBeDisabled()
        expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')
        fireEvent.click(saveButton)
        expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Shifts card (spec 0026, row 77, AC-5)
  // ---------------------------------------------------------------------------
  describe('Shifts card (spec 0026, AC-5)', () => {
    const withShifts = (shiftsEnabled: boolean, shiftDropNoticeHours = 12) => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: { ...baseMockConfigData, shiftsEnabled, shiftDropNoticeHours },
        isLoading: false,
      })
    }

    it('renders a "Shifts" section with the switch bound to shiftsEnabled and the notice box', () => {
      withShifts(false, 12)
      render(<InstanceConfigurationPage />)

      const section = sectionNamed('shifts') as HTMLElement
      expect(section).toBeInTheDocument()
      expect(within(section).getByRole('heading', { name: 'Shifts' })).toBeInTheDocument()

      const toggle = document.getElementById('shiftsEnabled') as HTMLElement
      expect(section).toContainElement(toggle)
      expect(toggle).toHaveAttribute('role', 'switch')
      expect(toggle).toHaveAttribute('aria-checked', 'false')
      expect(toggle).not.toBeDisabled()
      expect(within(section).getByLabelText('Shifts')).toBe(toggle)

      const notice = document.getElementById('shiftDropNoticeHours') as HTMLInputElement
      expect(section).toContainElement(notice)
      expect(notice.value).toBe('12')
      expect(notice).not.toBeDisabled()
      expect(screen.getByLabelText('Notice to drop a shift, in hours')).toBe(notice)

      expect(within(section).getByRole('link', { name: 'Shift slots' })).toHaveAttribute('href', '/shift-slots')
    })

    it('shows the switch on when the saved setting is true', () => {
      withShifts(true, 24)
      render(<InstanceConfigurationPage />)
      expect(document.getElementById('shiftsEnabled')).toHaveAttribute('aria-checked', 'true')
      expect((document.getElementById('shiftDropNoticeHours') as HTMLInputElement).value).toBe('24')
    })

    it('says riders see the slots and can book them, with the link to them, when On', () => {
      withShifts(true)
      render(<InstanceConfigurationPage />)
      const section = sectionNamed('shifts') as HTMLElement
      expect(section).toHaveTextContent(
        'On. Riders see these slots in the app and can book them. Edit them on Shift slots.'
      )
      expect(within(section).getByRole('link', { name: 'Shift slots' })).toHaveAttribute('href', '/shift-slots')
      expect(section).not.toHaveTextContent('built')
    })

    it('says Off changes nothing and slots can still be prepared, when Off', () => {
      withShifts(false)
      render(<InstanceConfigurationPage />)
      expect(sectionNamed('shifts')).toHaveTextContent(
        'Off. No shift rule applies to anyone. You can still prepare the slots on Shift slots.'
      )
    })

    it('switching Shifts on puts it on the bar and Save sends shiftsEnabled: true as a boolean, with the shifts sentence', async () => {
      withShifts(false)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('shiftsEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^Shifts Off →\s*(?:changes to )?On$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ shiftsEnabled: true })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description: 'Saved: Shifts. Riders see and book shifts in the app only while Shifts is on.',
          })
        )
      })
    })

    it('switching Shifts off sends shiftsEnabled: false (not dropped)', async () => {
      withShifts(true)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('shiftsEnabled') as HTMLElement)
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ shiftsEnabled: false })
      })
    })

    it('editing the notice sends shiftDropNoticeHours as a number, 0 included', async () => {
      withShifts(false, 12)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('shiftDropNoticeHours') as HTMLInputElement, { target: { value: '0' } })
      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByText('Notice to drop a shift, in hours')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ shiftDropNoticeHours: 0 })
      })
    })

    it('emptying the notice blocks Save and is never sent', () => {
      withShifts(false, 12)
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('shiftDropNoticeHours') as HTMLInputElement, { target: { value: '' } })

      expect(document.getElementById('save-all-blockers')?.textContent).toContain('Notice to drop a shift, in hours is empty')
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // Timed offers card (spec 0031, row 22, AC-1)
  // ---------------------------------------------------------------------------
  describe('Timed offers settings (spec 0031, AC-1)', () => {
    const withTimedOffers = (
      offerTimingEnabled: boolean,
      offerLeadMinutes = 3,
      offerTimingCandidates = 5
    ) => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          offerTimingEnabled,
          offerLeadMinutes,
          offerTimingCandidates,
        },
        isLoading: false,
      })
    }

    it('renders Timed offers switch bound to offerTimingEnabled and the two number fields with range limits', () => {
      withTimedOffers(false, 3, 5)
      render(<InstanceConfigurationPage />)

      const section = sectionNamed('offers') as HTMLElement
      expect(section).toBeInTheDocument()

      // Switch
      const toggle = document.getElementById('offerTimingEnabled') as HTMLElement
      expect(section).toContainElement(toggle)
      expect(toggle).toHaveAttribute('role', 'switch')
      expect(toggle).toHaveAttribute('aria-checked', 'false')
      expect(toggle).not.toBeDisabled()
      expect(within(section).getByLabelText('Timed offers')).toBe(toggle)

      // Number field 1: offerLeadMinutes (min 0, max 30)
      const leadInput = document.getElementById('offerLeadMinutes') as HTMLInputElement
      expect(section).toContainElement(leadInput)
      expect(leadInput.value).toBe('3')
      expect(leadInput).toHaveAttribute('min', '0')
      expect(leadInput).toHaveAttribute('max', '30')
      expect(leadInput).not.toBeDisabled()
      expect(screen.getByLabelText('Lead time before an offer (minutes)')).toBe(leadInput)

      // Number field 2: offerTimingCandidates (min 1, max 20)
      const candidatesInput = document.getElementById('offerTimingCandidates') as HTMLInputElement
      expect(section).toContainElement(candidatesInput)
      expect(candidatesInput.value).toBe('5')
      expect(candidatesInput).toHaveAttribute('min', '1')
      expect(candidatesInput).toHaveAttribute('max', '20')
      expect(candidatesInput).not.toBeDisabled()
      expect(screen.getByLabelText('Riders compared by road time')).toBe(candidatesInput)
    })

    it('shows the switch on when the saved setting is true', () => {
      withTimedOffers(true, 5, 10)
      render(<InstanceConfigurationPage />)

      const toggle = document.getElementById('offerTimingEnabled') as HTMLElement
      expect(toggle).toHaveAttribute('aria-checked', 'true')

      const leadInput = document.getElementById('offerLeadMinutes') as HTMLInputElement
      expect(leadInput.value).toBe('5')

      const candidatesInput = document.getElementById('offerTimingCandidates') as HTMLInputElement
      expect(candidatesInput.value).toBe('10')
    })

    it('switching Timed offers on puts it on the bar and Save sends offerTimingEnabled: true with the timed offers toast sentence', async () => {
      withTimedOffers(false, 3, 5)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('offerTimingEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^Timed offers Off →\s*(?:changes to )?On$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ offerTimingEnabled: true })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description:
              'Saved: Timed offers. Timed offers apply to the next offer; an offer already out is not moved.',
          })
        )
      })
    })

    it('switching Timed offers off sends offerTimingEnabled: false (false switch is sent as false)', async () => {
      withTimedOffers(true, 3, 5)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('offerTimingEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^Timed offers On →\s*(?:changes to )?Off$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ offerTimingEnabled: false })
      })
    })

    it('editing offerLeadMinutes to 0 sends number 0 (min valid limit)', async () => {
      withTimedOffers(false, 3, 5)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const leadInput = document.getElementById('offerLeadMinutes') as HTMLInputElement
      fireEvent.change(leadInput, { target: { value: '0' } })

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByText('Lead time before an offer (minutes)')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ offerLeadMinutes: 0 })
      })
    })

    it('editing offerTimingCandidates sends number value (e.g. 20 upper limit)', async () => {
      withTimedOffers(false, 3, 5)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const candidatesInput = document.getElementById('offerTimingCandidates') as HTMLInputElement
      fireEvent.change(candidatesInput, { target: { value: '20' } })

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByText('Riders compared by road time')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ offerTimingCandidates: 20 })
      })
    })

    it('emptying offerLeadMinutes blocks Save and is never sent', () => {
      withTimedOffers(false, 3, 5)
      render(<InstanceConfigurationPage />)

      const leadInput = document.getElementById('offerLeadMinutes') as HTMLInputElement
      fireEvent.change(leadInput, { target: { value: '' } })

      expect(document.getElementById('save-all-blockers')?.textContent).toContain(
        'Lead time before an offer (minutes) is empty'
      )
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('emptying offerTimingCandidates blocks Save and is never sent', () => {
      withTimedOffers(false, 3, 5)
      render(<InstanceConfigurationPage />)

      const candidatesInput = document.getElementById('offerTimingCandidates') as HTMLInputElement
      fireEvent.change(candidatesInput, { target: { value: '' } })

      expect(document.getElementById('save-all-blockers')?.textContent).toContain(
        'Riders compared by road time is empty'
      )
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('timed offers fields are not drawn before the settings load (spec 0102, AC-15)', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
      })
      render(<InstanceConfigurationPage />)

      expect(document.getElementById('offerTimingEnabled')).toBeNull()
      expect(document.getElementById('offerLeadMinutes')).toBeNull()
      expect(document.getElementById('offerTimingCandidates')).toBeNull()
    })

    it('disables the two number boxes and shows "Not loaded yet" next to Timed offers switch when offerTimingEnabled is null on loaded page', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          offerTimingEnabled: null,
          offerLeadMinutes: 3,
          offerTimingCandidates: 5,
        },
        isLoading: false,
      })

      render(<InstanceConfigurationPage />)

      const toggle = document.getElementById('offerTimingEnabled') as HTMLElement
      expect(toggle).toBeDisabled()
      const switchContainer = toggle.parentElement as HTMLElement
      expect(within(switchContainer).getByText('Not loaded yet')).toBeInTheDocument()

      const leadInput = document.getElementById('offerLeadMinutes') as HTMLInputElement
      expect(leadInput).toBeDisabled()

      const candidatesInput = document.getElementById('offerTimingCandidates') as HTMLInputElement
      expect(candidatesInput).toBeDisabled()
    })
  })

  // ---------------------------------------------------------------------------
  // Restaurant delays card (spec 0033, AC-1)
  // ---------------------------------------------------------------------------
  describe('Restaurant delays settings (spec 0033, AC-1)', () => {
    const withRestaurantDelays = (
      waitPayEnabled: boolean,
      waitPayFreeMinutes = 5,
      waitPayCentsPerMinute = 10,
      waitLimitMinutes = 10
    ) => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          waitPayEnabled,
          waitPayFreeMinutes,
          waitPayCentsPerMinute,
          waitLimitMinutes,
        },
        isLoading: false,
      })
    }

    it('renders Restaurant delays section with the switch bound to waitPayEnabled and the three number fields with range limits', () => {
      withRestaurantDelays(false, 5, 10, 10)
      render(<InstanceConfigurationPage />)

      const section = sectionNamed('restaurant-delays') as HTMLElement
      expect(section).toBeInTheDocument()
      expect(within(section).getByRole('heading', { name: 'Restaurant delays' })).toBeInTheDocument()

      // Switch
      const toggle = document.getElementById('waitPayEnabled') as HTMLElement
      expect(section).toContainElement(toggle)
      expect(toggle).toHaveAttribute('role', 'switch')
      expect(toggle).toHaveAttribute('aria-checked', 'false')
      expect(toggle).not.toBeDisabled()
      expect(within(section).getByLabelText('Delay pay')).toBe(toggle)

      // Three number boxes
      const freeMinutes = document.getElementById('waitPayFreeMinutes') as HTMLInputElement
      expect(section).toContainElement(freeMinutes)
      expect(freeMinutes.value).toBe('5')
      expect(freeMinutes).toHaveAttribute('min', '0')
      expect(freeMinutes).toHaveAttribute('max', '60')
      expect(freeMinutes).not.toBeDisabled()

      const centsPerMinute = document.getElementById('waitPayCentsPerMinute') as HTMLInputElement
      expect(section).toContainElement(centsPerMinute)
      expect(centsPerMinute.value).toBe('10')
      expect(centsPerMinute).toHaveAttribute('min', '0')
      expect(centsPerMinute).toHaveAttribute('max', '200')
      expect(centsPerMinute).not.toBeDisabled()

      const waitLimit = document.getElementById('waitLimitMinutes') as HTMLInputElement
      expect(section).toContainElement(waitLimit)
      expect(waitLimit.value).toBe('10')
      expect(waitLimit).toHaveAttribute('min', '1')
      expect(waitLimit).toHaveAttribute('max', '60')
      expect(waitLimit).not.toBeDisabled()
    })

    it('shows the switch on when the saved setting is true', () => {
      withRestaurantDelays(true, 10, 20, 15)
      render(<InstanceConfigurationPage />)

      const toggle = document.getElementById('waitPayEnabled') as HTMLElement
      expect(toggle).toHaveAttribute('aria-checked', 'true')

      const freeMinutes = document.getElementById('waitPayFreeMinutes') as HTMLInputElement
      expect(freeMinutes.value).toBe('10')

      const centsPerMinute = document.getElementById('waitPayCentsPerMinute') as HTMLInputElement
      expect(centsPerMinute.value).toBe('20')

      const waitLimit = document.getElementById('waitLimitMinutes') as HTMLInputElement
      expect(waitLimit.value).toBe('15')
    })

    it('switching Delay pay on puts it on the bar and Save sends waitPayEnabled: true with the restaurant delays toast sentence', async () => {
      withRestaurantDelays(false, 5, 10, 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('waitPayEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^Delay pay Off →\s*(?:changes to )?On$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ waitPayEnabled: true })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description:
              'Saved: Delay pay. Restaurant delay settings apply to waits that end from now on; a wait already paid keeps its amount.',
          })
        )
      })
    })

    it('switching Delay pay off sends waitPayEnabled: false (false switch is sent as false)', async () => {
      withRestaurantDelays(true, 5, 10, 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('waitPayEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^Delay pay On →\s*(?:changes to )?Off$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ waitPayEnabled: false })
      })
    })

    it('editing waitPayFreeMinutes to 0 sends number 0 (min valid limit)', async () => {
      withRestaurantDelays(false, 5, 10, 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('waitPayFreeMinutes') as HTMLInputElement, {
        target: { value: '0' },
      })

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ waitPayFreeMinutes: 0 })
      })
    })

    it('editing waitPayCentsPerMinute to 0 sends number 0 (min valid limit)', async () => {
      withRestaurantDelays(false, 5, 10, 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('waitPayCentsPerMinute') as HTMLInputElement, {
        target: { value: '0' },
      })

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ waitPayCentsPerMinute: 0 })
      })
    })

    it('editing waitLimitMinutes to 1 sends number 1 (min valid limit)', async () => {
      withRestaurantDelays(false, 5, 10, 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('waitLimitMinutes') as HTMLInputElement, {
        target: { value: '1' },
      })

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ waitLimitMinutes: 1 })
      })
    })

    it('editing all three delay boxes together sends all three in one save', async () => {
      withRestaurantDelays(false, 5, 10, 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('waitPayFreeMinutes') as HTMLInputElement, {
        target: { value: '10' },
      })
      fireEvent.change(document.getElementById('waitPayCentsPerMinute') as HTMLInputElement, {
        target: { value: '25' },
      })
      fireEvent.change(document.getElementById('waitLimitMinutes') as HTMLInputElement, {
        target: { value: '15' },
      })

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({
          waitPayFreeMinutes: 10,
          waitPayCentsPerMinute: 25,
          waitLimitMinutes: 15,
        })
      })
    })

    it('empty delay fields are flagged as blockers and disable Save', () => {
      withRestaurantDelays(false, 5, 10, 10)
      render(<InstanceConfigurationPage />)

      fireEvent.change(document.getElementById('waitPayFreeMinutes') as HTMLInputElement, {
        target: { value: '' },
      })

      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Free minutes after the promised time is empty')
      expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
    })

    it('restaurant delays fields are not drawn before the settings load (spec 0102, AC-15)', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
      })
      render(<InstanceConfigurationPage />)

      expect(document.getElementById('waitPayEnabled')).toBeNull()
      expect(document.getElementById('waitPayFreeMinutes')).toBeNull()
      expect(document.getElementById('waitPayCentsPerMinute')).toBeNull()
      expect(document.getElementById('waitLimitMinutes')).toBeNull()
    })

    it('disables the three number boxes and shows "Not loaded yet" next to Delay pay switch when waitPayEnabled is null on loaded page', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          waitPayEnabled: null,
          waitPayFreeMinutes: 5,
          waitPayCentsPerMinute: 10,
          waitLimitMinutes: 10,
        },
        isLoading: false,
      })

      render(<InstanceConfigurationPage />)

      const toggle = document.getElementById('waitPayEnabled') as HTMLElement
      expect(toggle).toBeDisabled()
      const switchContainer = toggle.parentElement as HTMLElement
      expect(within(switchContainer).getByText('Not loaded yet')).toBeInTheDocument()

      const freeMinutes = document.getElementById('waitPayFreeMinutes') as HTMLInputElement
      expect(freeMinutes).toBeDisabled()

      const centsPerMinute = document.getElementById('waitPayCentsPerMinute') as HTMLInputElement
      expect(centsPerMinute).toBeDisabled()

      const waitLimit = document.getElementById('waitLimitMinutes') as HTMLInputElement
      expect(waitLimit).toBeDisabled()
    })
  })

  // ---------------------------------------------------------------------------
  // Two orders card (spec 0048, row 80, AC-1, AC-12)
  // ---------------------------------------------------------------------------
  describe('Two orders card (spec 0048, row 80, AC-1, AC-12)', () => {
    const withTwoOrders = (
      stackingEnabled = false,
      twoOrderPolicy = 'SHORTAGE_ONLY',
      twoOrderDelayLimitMinutes = 10,
      addOnOffersEnabled = false,
      addOnMoment = 'BEFORE_PICKUP',
      stackPairBlockMinutes = 20
    ) => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          ...baseMockConfigData,
          stackingEnabled,
          twoOrderPolicy,
          twoOrderDelayLimitMinutes,
          addOnOffersEnabled,
          addOnMoment,
          stackPairBlockMinutes,
        },
        isLoading: false,
      })
    }

    it('renders a "Two orders" section with description and controls', () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10)
      render(<InstanceConfigurationPage />)

      const section = sectionNamed('two-orders') as HTMLElement
      expect(section).toBeInTheDocument()
      expect(within(section).getByRole('heading', { name: 'Two orders' })).toBeInTheDocument()
      expect(
        within(section).getByText('Whether one rider may be offered two orders at once, and within which limits.')
      ).toBeInTheDocument()

      const switchEl = document.getElementById('stackingEnabled') as HTMLElement
      expect(switchEl).toBeInTheDocument()
      expect(switchEl).toHaveAttribute('role', 'switch')
      expect(switchEl).toHaveAttribute('aria-checked', 'false')

      const policySelect = document.getElementById('twoOrderPolicy') as HTMLSelectElement
      expect(policySelect).toBeInTheDocument()
      expect(policySelect.value).toBe('SHORTAGE_ONLY')
      expect(within(policySelect).getByText('Only when no free rider is a good fit')).toBeInTheDocument()
      expect(within(policySelect).getByText('Whenever the two orders fit')).toBeInTheDocument()

      const delayInput = document.getElementById('twoOrderDelayLimitMinutes') as HTMLInputElement
      expect(delayInput).toBeInTheDocument()
      expect(delayInput.value).toBe('10')
      expect(delayInput).toHaveAttribute('min', '0')
      expect(delayInput).toHaveAttribute('max', '30')

      const addOnSwitch = document.getElementById('addOnOffersEnabled') as HTMLElement
      expect(addOnSwitch).toBeInTheDocument()
      expect(addOnSwitch).toHaveAttribute('role', 'switch')
      expect(addOnSwitch).toHaveAttribute('aria-checked', 'false')

      const momentSelect = document.getElementById('addOnMoment') as HTMLSelectElement
      expect(momentSelect).toBeInTheDocument()
      expect(momentSelect.value).toBe('BEFORE_PICKUP')
      expect(within(momentSelect).getByText('Before the first pickup')).toBeInTheDocument()
      expect(within(momentSelect).getByText('Any time before the first drop off')).toBeInTheDocument()
      expect(within(momentSelect).getByText('Same restaurant, before the pickup')).toBeInTheDocument()
    })

    it('shows the switch on when the saved setting is true', () => {
      withTwoOrders(true, 'WHENEVER_FITS', 15)
      render(<InstanceConfigurationPage />)

      const switchEl = document.getElementById('stackingEnabled') as HTMLElement
      expect(switchEl).toHaveAttribute('aria-checked', 'true')
      const policySelect = document.getElementById('twoOrderPolicy') as HTMLSelectElement
      expect(policySelect.value).toBe('WHENEVER_FITS')
      const delayInput = document.getElementById('twoOrderDelayLimitMinutes') as HTMLInputElement
      expect(delayInput.value).toBe('15')
    })

    it('switching Stacking on puts it on the save bar and Save sends stackingEnabled: true with the two orders success message', async () => {
      withTwoOrders(false)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('stackingEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^Two orders offered together Off →\s*(?:changes to )?On$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ stackingEnabled: true })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description: expect.stringContaining(
              'Two orders together: applies to the next offer; offers already out and jobs already taken are unchanged.'
            ),
          })
        )
      })
    })

    it('switching Stacking off sends stackingEnabled: false (not dropped)', async () => {
      withTwoOrders(true)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('stackingEnabled') as HTMLElement)
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ stackingEnabled: false })
      })
    })

    it('changing twoOrderPolicy to WHENEVER_FITS puts it on the save bar in words (not codes) and Save sends the new value', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const policySelect = document.getElementById('twoOrderPolicy') as HTMLSelectElement
      fireEvent.change(policySelect, { target: { value: 'WHENEVER_FITS' } })

      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      // Spec 0048 (row 80 review fix): save bar names policy in card's words, not raw codes
      expect(item).toHaveTextContent(
        /When two orders may go together.*Only when no free rider is a good fit.*→.*Whenever the two orders fit/
      )
      expect(item).not.toHaveTextContent('SHORTAGE_ONLY')
      expect(item).not.toHaveTextContent('WHENEVER_FITS')

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ twoOrderPolicy: 'WHENEVER_FITS' })
      })
    })

    it('changing twoOrderPolicy from WHENEVER_FITS back to SHORTAGE_ONLY shows words on the save bar', async () => {
      withTwoOrders(false, 'WHENEVER_FITS')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const policySelect = document.getElementById('twoOrderPolicy') as HTMLSelectElement
      fireEvent.change(policySelect, { target: { value: 'SHORTAGE_ONLY' } })

      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      expect(item).toHaveTextContent(
        /When two orders may go together.*Whenever the two orders fit.*→.*Only when no free rider is a good fit/
      )
      expect(item).not.toHaveTextContent('WHENEVER_FITS')
      expect(item).not.toHaveTextContent('SHORTAGE_ONLY')

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ twoOrderPolicy: 'SHORTAGE_ONLY' })
      })
    })

    it('falls back to raw code on save bar if an unknown policy code is present', () => {
      withTwoOrders(false, 'UNKNOWN_POLICY')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const policySelect = document.getElementById('twoOrderPolicy') as HTMLSelectElement
      fireEvent.change(policySelect, { target: { value: 'WHENEVER_FITS' } })

      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      // Unknown code from backend falls back to raw option string in optionLabel
      expect(item).toHaveTextContent(
        /When two orders may go together.*UNKNOWN_POLICY.*→.*Whenever the two orders fit/
      )
    })

    it('editing twoOrderDelayLimitMinutes sends the number, 0 included', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const delayInput = document.getElementById('twoOrderDelayLimitMinutes') as HTMLInputElement
      fireEvent.change(delayInput, { target: { value: '0' } })

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ twoOrderDelayLimitMinutes: 0 })
      })
    })

    it('blocks save when twoOrderDelayLimitMinutes is emptied and names setting in blockers (spec 0048, row 80, AC-1)', () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10)
      render(<InstanceConfigurationPage />)

      const delayInput = document.getElementById('twoOrderDelayLimitMinutes') as HTMLInputElement
      fireEvent.change(delayInput, { target: { value: '' } })

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')

      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Most minutes a pair may delay a customer is empty')

      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('refuses a delay limit above 30 before saving (row 252)', () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10)
      render(<InstanceConfigurationPage />)
      const input = document.getElementById('twoOrderDelayLimitMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '35' } })

      // Row 252: the page refuses it before saving, under the box and in the bar, in the backend's words.
      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Most minutes a pair may delay a customer must be 30 or less')
      const field = input.closest('[data-slot="field"]') as HTMLElement
      expect(field.querySelector('[data-slot="field-error"]')?.textContent).toBe('Most minutes a pair may delay a customer must be 30 or less')
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()
    })

    it('refuses a negative delay limit before saving (row 252)', () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10)
      render(<InstanceConfigurationPage />)
      const input = document.getElementById('twoOrderDelayLimitMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '-5' } })

      // Row 252: the page refuses it before saving, under the box and in the bar, in the backend's words.
      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Most minutes a pair may delay a customer cannot be negative')
      const field = input.closest('[data-slot="field"]') as HTMLElement
      expect(field.querySelector('[data-slot="field-error"]')?.textContent).toBe('Most minutes a pair may delay a customer cannot be negative')
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()
    })

    it('editing stackPairBlockMinutes sends the number, 0 included (row 147)', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, false, 'BEFORE_PICKUP', 20)
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('stackPairBlockMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '0' } })

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ stackPairBlockMinutes: 0 })
      })
    })

    it('blocks save when stackPairBlockMinutes is emptied and names setting in blockers (row 147)', () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, false, 'BEFORE_PICKUP', 20)
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('stackPairBlockMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '' } })

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')

      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain(
        'Minutes before a turned down pair can be offered together again is empty'
      )

      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('refuses stackPairBlockMinutes above 60 before saving (row 147, row 252)', () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, false, 'BEFORE_PICKUP', 20)
      render(<InstanceConfigurationPage />)
      const input = document.getElementById('stackPairBlockMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '61' } })

      // Row 252: the page refuses it before saving, under the box and in the bar, in the backend's words.
      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain('Minutes before a turned down pair can be offered together again must be 60 or less')
      const field = input.closest('[data-slot="field"]') as HTMLElement
      expect(field.querySelector('[data-slot="field-error"]')?.textContent).toBe('Minutes before a turned down pair can be offered together again must be 60 or less')
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()
    })

    it('switching addOnOffersEnabled on puts it on the save bar and Save sends addOnOffersEnabled: true with success message', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, false, 'BEFORE_PICKUP')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('addOnOffersEnabled') as HTMLElement)

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByRole('listitem')).toHaveTextContent(/^One more order offered while on a job Off →\s*(?:changes to )?On$/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ addOnOffersEnabled: true })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description: expect.stringContaining(
              'One more order on a job: applies to the next offer; offers already out and jobs already taken are unchanged.'
            ),
          })
        )
      })
    })

    it('switching addOnOffersEnabled off sends addOnOffersEnabled: false', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, true, 'BEFORE_PICKUP')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      fireEvent.click(document.getElementById('addOnOffersEnabled') as HTMLElement)
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ addOnOffersEnabled: false })
      })
    })

    it('changing addOnMoment puts it on the save bar in words from ADD_ON_MOMENT_LABELS and Save sends new value', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, true, 'BEFORE_PICKUP')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const momentSelect = document.getElementById('addOnMoment') as HTMLSelectElement
      fireEvent.change(momentSelect, { target: { value: 'BEFORE_DROPOFF' } })

      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      // Spec 0048 (row 81): save bar names addOnMoment in card's words, not raw enum codes
      expect(item).toHaveTextContent(
        /When one more order may be offered.*Before the first pickup.*→.*Any time before the first drop off/
      )
      expect(item).not.toHaveTextContent('BEFORE_PICKUP')
      expect(item).not.toHaveTextContent('BEFORE_DROPOFF')

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ addOnMoment: 'BEFORE_DROPOFF' })
      })
    })

    it('changing addOnMoment to SAME_RESTAURANT shows words on save bar and Save sends value', async () => {
      withTwoOrders(false, 'SHORTAGE_ONLY', 10, true, 'BEFORE_PICKUP')
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const momentSelect = document.getElementById('addOnMoment') as HTMLSelectElement
      fireEvent.change(momentSelect, { target: { value: 'SAME_RESTAURANT' } })

      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      expect(item).toHaveTextContent(
        /When one more order may be offered.*Before the first pickup.*→.*Same restaurant, before the pickup/
      )
      expect(item).not.toHaveTextContent('SAME_RESTAURANT')

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ addOnMoment: 'SAME_RESTAURANT' })
      })
    })
  })
})

// Row 390: what the co-op calls its pay policies reaches every part of the settings page that names one.
describe('the settings page uses the saved policy names (row 390)', () => {
  const names = {
    FULL_COMPENSATION: { el: 'Όλη η αμοιβή', en: 'All of it' },
    HALF_COMPENSATION: { el: 'Η μισή', en: 'Just half' },
  }
  const data = {
    ...baseMockConfigData,
    cancellationPayoutPolicy: 'FULL_COMPENSATION',
    reassignmentPayoutPolicies: { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 },
    reassignmentPayoutPolicyNames: names,
    reassignmentPayoutDefaultPolicy: 'FULL_COMPENSATION',
  }
  const change = {
    id: 'ch-1',
    key: 'reassignmentPayoutDefaultPolicy',
    label: 'Default payout policy',
    subject: null,
    oldValue: 'HALF_COMPENSATION',
    newValue: 'FULL_COMPENSATION',
    at: '2026-12-25T10:00:00Z',
    changedBy: 'maria@coop.gr',
  }
  const changesQuery = useGetSettingChangesQuery as jest.Mock
  const noChanges = changesQuery.getMockImplementation()

  beforeEach(() => {
    jest.clearAllMocks()
    ;(useGetInstanceConfigOptionsQuery as jest.Mock).mockReturnValue({ data: mockOptionsData, isLoading: false })
    ;(useGetInstanceConfigQuery as jest.Mock).mockReturnValue({ data, isLoading: false })
    ;(useSetInstanceConfigMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    const page = { data: [change], pagination: { currentPage: 1, totalPages: 1, totalItems: 1 } }
    changesQuery.mockReturnValue({ data: page, currentData: page, isLoading: false, isFetching: false, isError: false })
  })
  afterAll(() => {
    changesQuery.mockImplementation(noChanges as () => unknown)
  })

  it.each([
    ['en', 'All of it', 'Just half'],
    ['el', 'Όλη η αμοιβή', 'Η μισή'],
  ] as const)('in %s: the cancelled job select, the save bar and the change history', (language, full, half) => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <InstanceConfigurationPage />
      </I18nextProvider>
    )
    const select = document.getElementById('cancellationPayoutPolicy') as HTMLSelectElement
    expect(Array.from(select.options).map((option) => option.text)).toEqual(
      expect.arrayContaining([`${full} (100%)`, `${half} (50%)`])
    )

    fireEvent.change(select, { target: { value: 'HALF_COMPENSATION' } })
    const saveBar = screen.getByTestId('save-bar')
    expect(saveBar.textContent).toContain(full)
    expect(saveBar.textContent).toContain(half)

    const history = document.querySelector('[data-section="change-history"]') as HTMLElement
    const cells = within(history).getAllByRole('cell').map((cell) => cell.querySelector('div')?.textContent)
    expect(cells.slice(2, 4)).toEqual([half, full])
  })
})
