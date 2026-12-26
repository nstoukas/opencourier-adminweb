import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { PartnerAvailabilityCard } from './PartnerAvailabilityCard'
import {
  useDisablePartnerMutation,
  useEnablePartnerMutation,
  useGetPartnerAvailabilityChangesQuery,
} from '../../../api/partnersApi'
import type { PartnerAdminDto, PartnerAvailabilityChangeAdminDto } from '../../../backend-admin-sdk'
import { PartnerAvailabilityHistoryCard } from './PartnerAvailabilityHistoryCard'
import { formatDate, formatTime } from '../../../i18n/format'
import { formatDate as formatPause } from '../../../ui-shared-utils'
import { usePageVisible } from '../../../hooks/usePageVisible'

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

jest.mock('../../../hooks/usePageVisible', () => ({
  usePageVisible: jest.fn(),
}))

jest.mock('../../../api/partnersApi', () => ({
  useDisablePartnerMutation: jest.fn(),
  useEnablePartnerMutation: jest.fn(),
  useGetPartnerAvailabilityChangesQuery: jest.fn(),
}))

const mockUseDisablePartnerMutation = useDisablePartnerMutation as jest.Mock
const mockUseEnablePartnerMutation = useEnablePartnerMutation as jest.Mock
const mockUseGetPartnerAvailabilityChangesQuery = useGetPartnerAvailabilityChangesQuery as jest.Mock
const mockUsePageVisible = usePageVisible as jest.Mock

describe('PartnerAvailabilityCard (spec 0029, AC-9)', () => {
  let mockDisableTrigger: jest.Mock
  let mockEnableTrigger: jest.Mock

  const samplePartner: PartnerAdminDto = {
    id: 'partner-123',
    name: 'Souvlaki Bar',
    phoneNumber: '+302421012345',
    logo: null,
    webhookUrl: null,
    usualPrepMinutes: 15,
    userId: 'u1',
    email: 'souvlaki@bar.gr',
    apiKeyCreatedAt: null,
    // It has an address, so an open restaurant reads as accepting (row 361).
    pickupAddress: {
      id: 'loc-1',
      street: 'Ermou',
      houseNumber: '120',
      city: 'Volos',
      state: '',
      zipCode: '38221',
      countryCode: 'GR',
      latitude: 39.36,
      longitude: 22.94,
      formattedAddress: 'Ermou 120, Volos',
    } as PartnerAdminDto['pickupAddress'],
    createdAt: new Date('2026-10-01T10:00:00.000Z'),
    updatedAt: new Date('2026-10-01T10:00:00.000Z'),
    availability: {
      busyExtraMinutes: null,
      pausedUntil: null,
      disabledAt: null,
      disabledReason: null,
      acceptingOrders: true,
      notAcceptingReason: null,
      notAcceptingCode: null,
      notAcceptingParams: null,
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockUsePageVisible.mockReturnValue(true)
    mockDisableTrigger = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) })
    mockEnableTrigger = jest.fn().mockReturnValue({ unwrap: jest.fn().mockResolvedValue({}) })

    mockUseDisablePartnerMutation.mockReturnValue([mockDisableTrigger, { isLoading: false }])
    mockUseEnablePartnerMutation.mockReturnValue([mockEnableTrigger, { isLoading: false }])
    mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    })
  })

  describe('Availability state display', () => {
    it('shows "Accepting orders." when acceptingOrders is true and busy mode is off', () => {
      render(<PartnerAvailabilityCard partner={samplePartner} />)

      expect(screen.getByRole('heading', { level: 2, name: 'Availability' })).toBeInTheDocument()
      const state = screen.getByTestId('availability-state')
      expect(state).toHaveTextContent('Accepting orders.')
      expect(screen.queryByText(/Busy mode:/)).toBeNull()
    })

    it('shows "Accepting orders." fallback when availability object is undefined', () => {
      const partnerNoAvail = { ...samplePartner, availability: undefined }
      render(<PartnerAvailabilityCard partner={partnerNoAvail} />)

      expect(screen.getByTestId('availability-state')).toHaveTextContent('Accepting orders.')
    })

    // Row 361: this card alone, for a restaurant that never set an address.
    it.each([
      ['open for orders', samplePartner.availability],
      ['with no availability answer', undefined],
    ])('with no pickup address, %s: says why it cannot send orders, not that it accepts them', (_case, availability) => {
      render(<PartnerAvailabilityCard partner={{ ...samplePartner, availability, pickupAddress: null }} />)

      expect(screen.getByTestId('availability-state')).toHaveTextContent(
        /^No pickup address yet, so it cannot send orders\.$/,
      )
      expect(screen.queryByText(/Accepting orders/)).toBeNull()
    })

    it('shows the server refusal reason when acceptingOrders is false (e.g. disabled)', () => {
      const disabledPartner: PartnerAdminDto = {
        ...samplePartner,
        availability: {
          busyExtraMinutes: null,
          pausedUntil: null,
          disabledAt: new Date('2026-11-09T10:00:00.000Z'),
          disabledReason: 'Health inspection pending',
          acceptingOrders: false,
          notAcceptingReason: 'The co-op has disabled this restaurant: Health inspection pending',
          notAcceptingCode: null,
          notAcceptingParams: null,
        },
      }

      render(<PartnerAvailabilityCard partner={disabledPartner} />)

      const state = screen.getByTestId('availability-state')
      expect(state).toHaveTextContent('The co-op has disabled this restaurant: Health inspection pending')
    })

    it('shows the pause refusal sentence when acceptingOrders is false due to a pause', () => {
      const pausedPartner: PartnerAdminDto = {
        ...samplePartner,
        availability: {
          busyExtraMinutes: null,
          pausedUntil: new Date('2026-11-09T14:30:00.000Z'),
          disabledAt: null,
          disabledReason: null,
          acceptingOrders: false,
          notAcceptingReason: 'Ordering is paused until 14:30.',
          notAcceptingCode: null,
          notAcceptingParams: null,
        },
      }

      render(<PartnerAvailabilityCard partner={pausedPartner} />)

      const state = screen.getByTestId('availability-state')
      expect(state).toHaveTextContent('Ordering is paused until 14:30.')
    })

    it('shows busy mode line when busyExtraMinutes is active', () => {
      const busyPartner: PartnerAdminDto = {
        ...samplePartner,
        availability: {
          busyExtraMinutes: 15,
          pausedUntil: null,
          disabledAt: null,
          disabledReason: null,
          acceptingOrders: true,
          notAcceptingReason: null,
          notAcceptingCode: null,
          notAcceptingParams: null,
        },
      }

      render(<PartnerAvailabilityCard partner={busyPartner} />)

      expect(screen.getByText('Busy mode: +15 min on new orders.')).toBeInTheDocument()
    })
  })

  describe('Disable action and dialog', () => {
    it('shows "Disable" button when partner is enabled, and opens dialog with textarea', () => {
      render(<PartnerAvailabilityCard partner={samplePartner} />)

      const disableBtn = screen.getByRole('button', { name: 'Disable' })
      expect(disableBtn).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull()

      fireEvent.click(disableBtn)

      expect(screen.getByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeInTheDocument()
      expect(
        screen.getByText('It keeps its sign in but cannot place orders. The restaurant reads your reason.')
      ).toBeInTheDocument()
      const textarea = screen.getByLabelText('Reason')
      expect(textarea).toBeInTheDocument()
      expect(textarea).toHaveAttribute('maxLength', '200')
    })

    it('refuses empty or whitespace-only reason with an error message and does not call the mutation', () => {
      render(<PartnerAvailabilityCard partner={samplePartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))

      const dialog = screen.getByRole('dialog')
      const submitBtn = within(dialog).getByRole('button', { name: 'Disable' })
      fireEvent.click(submitBtn)

      expect(screen.getByRole('alert')).toHaveTextContent('Give a reason, up to 200 characters.')
      expect(mockDisableTrigger).not.toHaveBeenCalled()

      // Fill only whitespace
      fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: '    ' } })
      fireEvent.click(submitBtn)

      expect(screen.getByRole('alert')).toHaveTextContent('Give a reason, up to 200 characters.')
      expect(mockDisableTrigger).not.toHaveBeenCalled()
    })

    it('refuses reason longer than 200 characters with an error message and does not call the mutation', () => {
      render(<PartnerAvailabilityCard partner={samplePartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))

      const dialog = screen.getByRole('dialog')
      const submitBtn = within(dialog).getByRole('button', { name: 'Disable' })
      const textarea = within(dialog).getByLabelText('Reason')

      // fireEvent.change bypasses textarea maxLength to test the component logic guard
      const overLongReason = 'a'.repeat(201)
      fireEvent.change(textarea, { target: { value: overLongReason } })
      fireEvent.click(submitBtn)

      expect(screen.getByRole('alert')).toHaveTextContent('Give a reason, up to 200 characters.')
      expect(mockDisableTrigger).not.toHaveBeenCalled()
    })

    it('submits reason of exactly 200 characters successfully', async () => {
      mockDisableTrigger.mockReturnValue({
        unwrap: jest.fn().mockResolvedValue({ id: 'partner-123' }),
      })

      render(<PartnerAvailabilityCard partner={samplePartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))

      const dialog = screen.getByRole('dialog')
      const exact200Reason = 'b'.repeat(200)
      fireEvent.change(within(dialog).getByLabelText('Reason'), {
        target: { value: exact200Reason },
      })

      const dialogDisableBtn = within(dialog).getByRole('button', { name: 'Disable' })
      fireEvent.click(dialogDisableBtn)

      await waitFor(() => {
        expect(mockDisableTrigger).toHaveBeenCalledTimes(1)
        expect(mockDisableTrigger).toHaveBeenCalledWith({
          id: 'partner-123',
          reason: exact200Reason,
        })
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Souvlaki Bar is disabled.',
        })
      })

      // Dialog is closed
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeNull()
      })
    })

    it('submits valid trimmed reason, toasts success and closes dialog', async () => {
      mockDisableTrigger.mockReturnValue({
        unwrap: jest.fn().mockResolvedValue({ id: 'partner-123' }),
      })

      render(<PartnerAvailabilityCard partner={samplePartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))

      const dialog = screen.getByRole('dialog')
      fireEvent.change(within(dialog).getByLabelText('Reason'), {
        target: { value: '  Overdue fee payments  ' },
      })

      const dialogDisableBtn = within(dialog).getByRole('button', { name: 'Disable' })
      fireEvent.click(dialogDisableBtn)

      await waitFor(() => {
        expect(mockDisableTrigger).toHaveBeenCalledTimes(1)
        expect(mockDisableTrigger).toHaveBeenCalledWith({
          id: 'partner-123',
          reason: 'Overdue fee payments',
        })
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Souvlaki Bar is disabled.',
        })
      })

      // Dialog is closed
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeNull()
      })
    })

    it('displays error in dialog when disable mutation fails', async () => {
      mockDisableTrigger.mockReturnValue({
        unwrap: jest.fn().mockRejectedValue({ statusCode: 500, message: 'Server failed to disable restaurant' }),
      })

      render(<PartnerAvailabilityCard partner={samplePartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))
      const dialog = screen.getByRole('dialog')
      fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Seasonal closure' } })

      const dialogDisableBtn = within(dialog).getByRole('button', { name: 'Disable' })
      fireEvent.click(dialogDisableBtn)

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Server failed to disable restaurant')
      })
      // Dialog remains open
      expect(screen.getByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeInTheDocument()
    })

    it('disables dialog Disable button while mutation is loading', () => {
      mockUseDisablePartnerMutation.mockReturnValue([mockDisableTrigger, { isLoading: true }])

      render(<PartnerAvailabilityCard partner={samplePartner} />)
      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))

      const dialog = screen.getByRole('dialog')
      const dialogDisableBtn = within(dialog).getByRole('button', { name: 'Disable' })
      expect(dialogDisableBtn).toBeDisabled()
    })

    it('closes dialog on Cancel click without calling mutation', () => {
      render(<PartnerAvailabilityCard partner={samplePartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Disable' }))
      expect(screen.getByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeNull()
      expect(mockDisableTrigger).not.toHaveBeenCalled()
    })

    it('returns focus to the Disable button after dialog closes (onCloseAutoFocus)', async () => {
      render(<PartnerAvailabilityCard partner={samplePartner} />)

      const mainDisableBtn = screen.getByRole('button', { name: 'Disable' })
      fireEvent.click(mainDisableBtn)

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Disable Souvlaki Bar' })).toBeNull()
        expect(document.activeElement).toBe(mainDisableBtn)
      })
    })
  })

  describe('Enable action', () => {
    const disabledPartner: PartnerAdminDto = {
      ...samplePartner,
      availability: {
        busyExtraMinutes: null,
        pausedUntil: null,
        disabledAt: new Date('2026-11-09T10:00:00.000Z'),
        disabledReason: 'Health inspection pending',
        acceptingOrders: false,
        notAcceptingReason: 'The co-op has disabled this restaurant: Health inspection pending',
        notAcceptingCode: null,
        notAcceptingParams: null,
      },
    }

    it('shows "Enable" button (and no "Disable" button) when partner is disabled', () => {
      render(<PartnerAvailabilityCard partner={disabledPartner} />)

      expect(screen.getByRole('button', { name: 'Enable' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Disable' })).toBeNull()
    })

    it('calls enablePartner mutation and toasts success on click', async () => {
      mockEnableTrigger.mockReturnValue({
        unwrap: jest.fn().mockResolvedValue({ id: 'partner-123' }),
      })

      render(<PartnerAvailabilityCard partner={disabledPartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Enable' }))

      await waitFor(() => {
        expect(mockEnableTrigger).toHaveBeenCalledTimes(1)
        expect(mockEnableTrigger).toHaveBeenCalledWith({ id: 'partner-123' })
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Souvlaki Bar is enabled.',
        })
      })
    })

    it('toasts error with destructive variant when enable mutation fails', async () => {
      mockEnableTrigger.mockReturnValue({
        unwrap: jest.fn().mockRejectedValue({ statusCode: 500, message: 'Enable failed' }),
      })

      render(<PartnerAvailabilityCard partner={disabledPartner} />)

      fireEvent.click(screen.getByRole('button', { name: 'Enable' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Enable failed',
          variant: 'destructive',
        })
      })
    })

    it('disables Enable button while mutation is in progress', () => {
      mockUseEnablePartnerMutation.mockReturnValue([mockEnableTrigger, { isLoading: true }])

      render(<PartnerAvailabilityCard partner={disabledPartner} />)

      expect(screen.getByRole('button', { name: 'Enable' })).toBeDisabled()
    })
  })

  // Spec 0100 (AC-18): the history is a card of its own, a timeline with who under each change.
  describe('Availability history list (AC-9: last 50 changes)', () => {
    it('shows "No changes yet." when history list is empty', () => {
      mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({
        currentData: [],
        isLoading: false,
        isError: false,
      })

      render(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      expect(screen.getByRole('heading', { level: 2, name: 'Availability history' })).toBeInTheDocument()
      expect(screen.getByText('No changes yet.')).toBeInTheDocument()
    })

    it('shows "Could not load the history." when query fails', () => {
      mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({
        currentData: undefined,
        isLoading: false,
        isError: true,
      })

      render(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      const errText = screen.getByText('Could not load the history.')
      expect(errText).toBeInTheDocument()
      expect(errText).toHaveClass('text-destructive')
    })

    it('renders all 6 change action types with formatted date, action words, and actor', () => {
      const now = new Date('2026-11-09T12:00:00.000Z')
      const pauseEnd = new Date('2026-11-09T14:30:00.000Z')

      const changes: PartnerAvailabilityChangeAdminDto[] = [
        {
          id: 'ch-1',
          action: 'BUSY_ON',
          actorRole: 'PARTNER',
          actorEmail: 'chef@souvlaki.gr',
          extraMinutes: 20,
          pausedUntil: null,
          reason: null,
          createdAt: now,
        },
        {
          id: 'ch-2',
          action: 'BUSY_OFF',
          actorRole: 'PARTNER',
          actorEmail: 'chef@souvlaki.gr',
          extraMinutes: null,
          pausedUntil: null,
          reason: null,
          createdAt: now,
        },
        {
          id: 'ch-3',
          action: 'PAUSED',
          actorRole: 'PARTNER',
          actorEmail: 'cashier@souvlaki.gr',
          extraMinutes: null,
          pausedUntil: pauseEnd,
          reason: null,
          createdAt: now,
        },
        {
          id: 'ch-4',
          action: 'RESUMED',
          actorRole: 'PARTNER',
          actorEmail: 'cashier@souvlaki.gr',
          extraMinutes: null,
          pausedUntil: null,
          reason: null,
          createdAt: now,
        },
        {
          id: 'ch-5',
          action: 'DISABLED',
          actorRole: 'ADMIN',
          actorEmail: 'admin@opencourier.org',
          extraMinutes: null,
          pausedUntil: null,
          reason: 'Non-payment of dues',
          createdAt: now,
        },
        {
          id: 'ch-6',
          action: 'ENABLED',
          actorRole: 'ADMIN',
          actorEmail: null, // Tests fallback to actorRole
          extraMinutes: null,
          pausedUntil: null,
          reason: null,
          createdAt: now,
        },
      ]

      mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({
        currentData: changes,
        isLoading: false,
        isError: false,
      })

      render(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      const items = screen.getAllByRole('listitem')
      expect(items).toHaveLength(6)

      // Each item: day and time, what happened, who.
      const expectedDate = `${formatDate(now, 'en')} ${formatTime(now, 'en')}`
      const expectedPauseDate = formatPause(pauseEnd)

      expect(items.map((item) => item.textContent)).toEqual([
        `${expectedDate}Busy mode on, +20 minPARTNER · chef@souvlaki.gr`,
        `${expectedDate}Busy mode offPARTNER · chef@souvlaki.gr`,
        `${expectedDate}Paused until ${expectedPauseDate}PARTNER · cashier@souvlaki.gr`,
        `${expectedDate}ResumedPARTNER · cashier@souvlaki.gr`,
        `${expectedDate}Disabled: Non-payment of duesADMIN · admin@opencourier.org`,
        // The role alone when there is no email.
        `${expectedDate}EnabledADMIN`,
      ])
    })

    it('a Disabled whose reason was erased after the co-op\'s period reads whole, with no colon left hanging (spec 0078, AC-7)', () => {
      mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({
        currentData: [
          {
            id: 'ch-erased',
            action: 'DISABLED',
            actorRole: 'ADMIN',
            actorEmail: 'admin@opencourier.org',
            extraMinutes: null,
            pausedUntil: null,
            reason: null,
            createdAt: new Date('2024-11-09T12:00:00.000Z'),
          },
        ],
        isLoading: false,
        isError: false,
      })
      render(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      expect(screen.getByRole('listitem')).toHaveTextContent(/DisabledADMIN · admin@opencourier\.org$/)
    })

    it('shows role and email when email is present, and role alone when email is null or undefined (AC-9)', () => {
      const now = new Date('2026-11-09T12:00:00.000Z')
      const changes: PartnerAvailabilityChangeAdminDto[] = [
        {
          id: 'ch-with-email',
          action: 'BUSY_ON',
          actorRole: 'ADMIN',
          actorEmail: 'admin@opencourier.org',
          extraMinutes: 10,
          pausedUntil: null,
          reason: null,
          createdAt: now,
        },
        {
          id: 'ch-without-email',
          action: 'BUSY_OFF',
          actorRole: 'PARTNER',
          actorEmail: null,
          extraMinutes: null,
          pausedUntil: null,
          reason: null,
          createdAt: now,
        },
      ]

      mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({
        currentData: changes,
        isLoading: false,
        isError: false,
      })

      render(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      const items = screen.getAllByRole('listitem')
      expect(items).toHaveLength(2)
      // Both role and email
      expect(items[0]).toHaveTextContent(/ADMIN · admin@opencourier\.org$/)
      // Role alone when email is null
      expect(items[1]).toHaveTextContent(/PARTNER$/)
      expect(items[1]).not.toHaveTextContent('·')
    })
  })

  describe('Polling for availability changes (spec 0029, AC-9, review holding)', () => {
    it('polls the history every 30 s while the page is visible, and not at all while it is hidden', () => {
      mockUsePageVisible.mockReturnValue(true)

      const { rerender } = render(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      // When tab is visible: polls every 30 s (30,000 ms)
      expect(mockUseGetPartnerAvailabilityChangesQuery).toHaveBeenCalledWith(
        { id: samplePartner.id },
        { refetchOnFocus: true, pollingInterval: 30_000 },
      )

      // When tab is hidden in background: polling interval drops to 0 (no polling)
      mockUsePageVisible.mockReturnValue(false)
      rerender(<PartnerAvailabilityHistoryCard partnerId={samplePartner.id} />)

      expect(mockUseGetPartnerAvailabilityChangesQuery).toHaveBeenCalledWith(
        { id: samplePartner.id },
        { refetchOnFocus: true, pollingInterval: 0 },
      )
    })
  })
})
