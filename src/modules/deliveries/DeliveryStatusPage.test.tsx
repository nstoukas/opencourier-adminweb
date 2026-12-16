import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import DeliveryStatusPage from '../../pages/deliveries/[deliveryId]/status'
import { EnumDeliveryStatus, EnumDeliveryEventType } from '../../shared-types'
import { useGetDeliveryQuery, useSubmitDeliveryEventMutation } from '../../api/deliveriesApi'

// Mock DefaultLayout to isolate the page without requiring full Redux store & App Router navigation
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="default-layout">{children}</div>
  ),
}))

// Mock next/router to control query params (specifically testing router.query.deliveryId vs router.query.id)
const mockRouter = {
  pathname: '/deliveries/[deliveryId]/status',
  query: { deliveryId: 'del-123' } as Record<string, string>,
  push: jest.fn(),
}
jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

// Mock admin page navigator
const mockGoToDeliveryDetails = jest.fn()
jest.mock('../../hooks/useAdminPageNavigator', () => ({
  useAdminPageNavigator: () => ({
    goToDeliveryDetails: mockGoToDeliveryDetails,
  }),
}))

// Mock RTK Query deliveriesApi endpoints
jest.mock('../../api/deliveriesApi', () => ({
  useGetDeliveryQuery: jest.fn(),
  useSubmitDeliveryEventMutation: jest.fn(),
}))

// Mock Radix Select primitive so select options can be triggered cleanly in JSDOM
jest.mock('@radix-ui/react-select', () => {
  const ReactActual = require('react') as typeof import('react')
  const { humanizeEventType } = require('../../utils/deliveryEventDisplay')
  const SelectContext = ReactActual.createContext<{ onValueChange?: (v: string) => void; value?: string }>({})
  return {
    Root: ({ children, onValueChange, value }: any) => (
      <SelectContext.Provider value={{ onValueChange, value }}>
        <div data-testid="radix-select-root">{children}</div>
      </SelectContext.Provider>
    ),
    Trigger: ({ children, ...props }: any) => (
      <button type="button" role="combobox" {...props}>
        {children}
      </button>
    ),
    Value: ({ placeholder, children }: any) => {
      const { value } = ReactActual.useContext(SelectContext)
      const display = children || (value ? humanizeEventType(value) : null) || placeholder
      return <span>{display}</span>
    },
    Icon: ({ children }: any) => <span>{children}</span>,
    Portal: ({ children }: any) => <div>{children}</div>,
    Content: ({ children }: any) => <div>{children}</div>,
    Viewport: ({ children }: any) => <div>{children}</div>,
    Item: ({ children, value, ...props }: any) => {
      const { onValueChange } = ReactActual.useContext(SelectContext)
      return (
        <div role="option" onClick={() => onValueChange && onValueChange(value)} {...props}>
          {children}
        </div>
      )
    },
    ItemText: ({ children }: any) => <span>{children}</span>,
    ItemIndicator: ({ children }: any) => <span>{children}</span>,
    Group: ({ children }: any) => <div>{children}</div>,
    Label: ({ children }: any) => <div>{children}</div>,
    Separator: () => <hr />,
  }
})

// Mock toast system
const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const mockUseGetDeliveryQuery = useGetDeliveryQuery as jest.Mock
const mockUseSubmitDeliveryEventMutation = useSubmitDeliveryEventMutation as jest.Mock
const mockSubmitDeliveryEvent = jest.fn()

const sampleDelivery = {
  id: 'del-123',
  status: EnumDeliveryStatus.CREATED,
  courierId: 'courier-assigned-99',
  matchedCourierId: 'courier-matched-42',
  dropoffName: 'Nikos Galis',
}

describe('DeliveryStatusPage (src/pages/deliveries/[deliveryId]/status.tsx)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRouter.query = { deliveryId: 'del-123' }
    mockUseGetDeliveryQuery.mockReturnValue({
      data: sampleDelivery,
      isLoading: false,
    })
    mockUseSubmitDeliveryEventMutation.mockReturnValue([
      mockSubmitDeliveryEvent,
      { isLoading: false },
    ])
  })

  describe('Hydration and rendering (Clause 1)', () => {
    it('renders delivery details and navigation without crashing', () => {
      render(<DeliveryStatusPage />)

      // Heading and container
      expect(screen.getByRole('heading', { name: 'Delivery del-123' })).toBeInTheDocument()
      expect(screen.getByText('Delivery Details')).toBeInTheDocument()

      // Delivery fields
      const statusBadge = screen.getByText('Created')
      expect(statusBadge).toBeInTheDocument()
      expect(statusBadge).toHaveAttribute('data-status', EnumDeliveryStatus.CREATED)
      expect(screen.queryByText('CREATED')).toBeNull()
      expect(screen.getByText('courier-assigned-99')).toBeInTheDocument()
      expect(screen.getByText('Nikos Galis')).toBeInTheDocument()

      // Back to delivery button
      const backButton = screen.getByRole('button', { name: 'Back to delivery' })
      expect(backButton).toBeInTheDocument()
      fireEvent.click(backButton)
      expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-123')
    })

    it('displays em dash (—) when courierId is empty or absent', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, courierId: '' },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      const courierLabel = screen.getByText('Courier ID').closest('label')
      expect(courierLabel).toHaveTextContent('—')
    })
    it('shows no raw enum text in page text (uses StatusBadge and humanized labels)', () => {
      render(<DeliveryStatusPage />)

      // The status must be rendered as a StatusBadge with data-status attribute
      const statusBadge = screen.getByText('Created')
      expect(statusBadge).toBeInTheDocument()
      expect(statusBadge).toHaveAttribute('data-status', EnumDeliveryStatus.CREATED)

      // No raw enum string should appear anywhere in the rendered page text
      const pageText = document.body.textContent || ''
      const rawStatuses = Object.values(EnumDeliveryStatus)
      for (const status of rawStatuses) {
        expect(pageText).not.toContain(status)
      }
      expect(pageText).not.toContain('ACCEPTED')
      expect(pageText).not.toContain('CANCELED')
      expect(pageText).not.toContain('ASSIGNING_COURIER')
    })
  })

  describe('Route parameter binding (router.query.deliveryId vs router.query.id)', () => {
    it('fetches delivery using router.query.deliveryId (not router.query.id)', () => {
      mockRouter.query = { deliveryId: 'del-correct-param' }
      render(<DeliveryStatusPage />)

      expect(mockUseGetDeliveryQuery).toHaveBeenCalledWith({ id: 'del-correct-param' })
    })

    it('fails to load delivery data if query only provides old router.query.id param', () => {
      mockRouter.query = { id: 'del-old-bug' }
      render(<DeliveryStatusPage />)

      // Because router.query.deliveryId is undefined, id passes ''
      expect(mockUseGetDeliveryQuery).toHaveBeenCalledWith({ id: '' })
    })
  })

  describe('Offered events and empty state handling (Clause 2)', () => {
    it('offers state machine transitions for current status and filters out FAILED (cancel through its dialog, row 254)', () => {
      // In STATE_MACHINE: CREATED transitions are ACCEPTED, CANCELED, and FAILED.
      // adminEventsForStatus must filter out FAILED; CANCELED is the Cancel delivery dialog's, not a menu option.
      render(<DeliveryStatusPage />)

      expect(screen.getByText('Change Status')).toBeInTheDocument()
      expect(screen.getByRole('option', { name: 'Accepted' })).toBeInTheDocument()
      expect(screen.queryByRole('option', { name: 'Canceled' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      expect(screen.queryByText('Failed')).toBeNull()
      expect(screen.queryByText(EnumDeliveryEventType.ACCEPTED)).toBeNull()
      expect(screen.queryByText(EnumDeliveryEventType.CANCELED)).toBeNull()
    })

    it('omits ACCEPTED from offered transitions when delivery has no rider ids', () => {
      // In CREATED without matchedCourierId or courierId, ACCEPTED is not allowed
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          courierId: undefined,
          matchedCourierId: undefined,
        },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(screen.getByText('Change Status')).toBeInTheDocument()
      // Row 254: cancel is the only step left, and it goes through its dialog.
      expect(screen.queryByRole('option', { name: 'Canceled' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      expect(screen.queryByText('Accepted')).toBeNull()
      expect(screen.queryByText('Failed')).toBeNull()
    })

    it('includes ACCEPTED when delivery has matchedCourierId', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          matchedCourierId: 'courier-matched-42',
          courierId: undefined,
        },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(screen.getByText('Accepted')).toBeInTheDocument()
    })

    it('includes ACCEPTED when delivery has courierId fallback', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          matchedCourierId: undefined,
          courierId: 'courier-assigned-99',
        },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(screen.getByText('Accepted')).toBeInTheDocument()
    })

    it('renders "No status change is possible from <status>." when no admin transitions exist', () => {
      // DROPPED_OFF has no transitions
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.DROPPED_OFF },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(
        screen.getByText('No status change is possible from Dropped Off.')
      ).toBeInTheDocument()
      expect(screen.queryByText(/DROPPED_OFF/)).toBeNull()
      // Form and submit button must not be rendered
      expect(screen.queryByRole('button', { name: /submit event/i })).toBeNull()
    })

    it('renders "No status change is possible from Canceled." when only FAILED transition was available', () => {
      // CANCELED only transitions to FAILED, which is excluded from admin events
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.CANCELED },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(
        screen.getByText('No status change is possible from Canceled.')
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /submit event/i })).toBeNull()
    })

    it('never offers Rejected for an ASSIGNING_COURIER delivery, with or without a rider (spec 0056, AC-1)', () => {
      // 1. With an open offer (matchedCourierId set)
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          status: EnumDeliveryStatus.ASSIGNING_COURIER,
          matchedCourierId: 'courier-matched-42',
          courierId: undefined,
        },
        isLoading: false,
      })

      const { rerender } = render(<DeliveryStatusPage />)

      // Row 254: an open offer is not a rider holding it, so no Dispatched; cancel is the dialog's.
      expect(screen.queryByText('Dispatched')).toBeNull()
      expect(screen.getByRole('option', { name: 'Accepted' })).toBeInTheDocument()
      expect(screen.queryByRole('option', { name: 'Canceled' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      expect(screen.queryByText('Rejected')).toBeNull()
      expect(screen.queryByText(EnumDeliveryEventType.REJECTED)).toBeNull()

      // 2. With no rider assigned or offered
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          status: EnumDeliveryStatus.ASSIGNING_COURIER,
          matchedCourierId: undefined,
          courierId: undefined,
        },
        isLoading: false,
      })

      rerender(<DeliveryStatusPage />)

      expect(screen.queryByText('Dispatched')).toBeNull()
      expect(screen.queryByRole('option', { name: 'Canceled' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      expect(screen.queryByText('Accepted')).toBeNull()
      expect(screen.queryByText('Rejected')).toBeNull()
      expect(screen.queryByText(EnumDeliveryEventType.REJECTED)).toBeNull()
    })
  })

  describe('Event submission and confirmation prompt (Clause 2)', () => {
    it('asks window.confirm first and sends nothing if admin cancels confirmation', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(false)

      render(<DeliveryStatusPage />)

      // Select an event (row 254: Canceled is no longer in this menu, so Accepted)
      fireEvent.click(screen.getByText('Accepted'))

      // Click submit
      const submitBtn = screen.getByRole('button', { name: 'Submit event' })
      fireEvent.click(submitBtn)

      await waitFor(() => {
        expect(confirmSpy).toHaveBeenCalledWith(
          'Submit "Accepted" for this delivery? Its status is now Created.'
        )
      })

      // Mutation is NOT dispatched because admin canceled
      expect(mockSubmitDeliveryEvent).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()

      confirmSpy.mockRestore()
    })

    it('submits non-ACCEPTED event with deliveryId from router param and courierId undefined', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'del-123', status: EnumDeliveryStatus.DISPATCHED }),
      })
      // Row 254: Canceled left this menu, so the non-ACCEPTED event is Dispatched, on a delivery a rider holds.
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ACCEPTED },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      // Select DISPATCHED event
      fireEvent.click(screen.getByText('Dispatched'))

      // Submit
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'del-123',
          eventType: EnumDeliveryEventType.DISPATCHED,
          courierId: undefined,
        })
      })

      // Shows success toast with server returned status
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Event submitted',
        description: 'Status is now Dispatched.',
      })

      confirmSpy.mockRestore()
    })

    it('submits ACCEPTED event with matchedCourierId when present', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'del-123', status: EnumDeliveryStatus.ASSIGNING_COURIER }),
      })

      render(<DeliveryStatusPage />)

      // Select ACCEPTED event
      fireEvent.click(screen.getByText('Accepted'))

      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'del-123',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'courier-matched-42',
        })
      })

      expect(mockToast).toHaveBeenCalledWith({
        title: 'Event submitted',
        description: 'Status is now Assigning Courier.',
      })

      confirmSpy.mockRestore()
    })

    it('submits ACCEPTED event with courierId fallback when matchedCourierId is missing', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'del-123', status: EnumDeliveryStatus.ASSIGNING_COURIER }),
      })

      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          matchedCourierId: undefined,
          courierId: 'courier-assigned-99',
        },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      // Select ACCEPTED event
      fireEvent.click(screen.getByText('Accepted'))

      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'del-123',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'courier-assigned-99',
        })
      })

      confirmSpy.mockRestore()
    })

    it('displays "Nothing changed" toast when the server returns the unchanged delivery status', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      // The server ignores an event with no legal transition and returns unchanged status
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'del-123', status: EnumDeliveryStatus.CREATED }),
      })

      render(<DeliveryStatusPage />)

      // Select ACCEPTED event (row 254: Canceled is no longer in this menu)
      fireEvent.click(screen.getByText('Accepted'))
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'del-123',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'courier-matched-42',
        })
      })

      expect(mockToast).toHaveBeenCalledWith({
        title: 'Nothing changed',
        description: 'The server did not apply "Accepted". Status is still Created.',
      })

      confirmSpy.mockRestore()
    })

    it('resets the form after a successful event submission', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'del-123', status: EnumDeliveryStatus.CANCELED }),
      })

      render(<DeliveryStatusPage />)

      const combobox = screen.getByRole('combobox')
      expect(combobox).toHaveTextContent('Select delivery event')

      // Select an event (row 254: Accepted, as Canceled left this menu)
      fireEvent.click(screen.getByText('Accepted'))
      expect(combobox).toHaveTextContent('Accepted')

      // Submit
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalled()
      })

      // Form reset restored combobox placeholder
      expect(combobox).toHaveTextContent('Select delivery event')

      confirmSpy.mockRestore()
    })

    it('displays destructive toast with backend error message on mutation failure', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.reject({ statusCode: 400, message: 'Server error' }),
      })

      render(<DeliveryStatusPage />)

      fireEvent.click(screen.getByText('Accepted'))
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Submit failed',
          description: 'Server error',
          variant: 'destructive',
        })
      })

      confirmSpy.mockRestore()
    })

    it('displays destructive toast with fallback message when mutation error has no message', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      // An error without a message property falls back to the generic message
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.reject({}),
      })

      render(<DeliveryStatusPage />)

      fireEvent.click(screen.getByText('Accepted'))
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Submit failed',
          description: 'Failed to change delivery status',
          variant: 'destructive',
        })
      })

      confirmSpy.mockRestore()
    })

    it('displays translated ADMIN_REJECTED_REFUSED sentence in toast for English and Greek readers (spec 0056, AC-4)', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            code: 'ADMIN_REJECTED_REFUSED',
            message: 'Raw server sentence that must not override the translation',
          }),
      })

      // 1. English reader
      const { unmount } = render(<DeliveryStatusPage />)

      fireEvent.click(screen.getByText('Accepted'))
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Submit failed',
          description:
            "Declining is the rider's answer to an offer. To move it, hand it to another rider.",
          variant: 'destructive',
        })
      })
      unmount()
      mockToast.mockClear()

      // 2. Greek reader: wrap in an I18nextProvider with a Greek i18n instance
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryStatusPage />
        </I18nextProvider>
      )

      fireEvent.click(screen.getByText('Έγινε αποδοχή'))
      fireEvent.click(screen.getByRole('button', { name: 'Καταχώριση συμβάντος' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Η καταχώριση απέτυχε',
          description:
            'Η απόρριψη είναι απάντηση του διανομέα. Για να μετακινήσετε την πρόταση, δώστε τη σε άλλον διανομέα.',
          variant: 'destructive',
        })
      })

      confirmSpy.mockRestore()
    })
  })

  // Row 254: no step that needs a rider is offered without one, and a cancel goes only through its dialog.
  describe('Only steps that can happen (row 254)', () => {
    const renderGreek = () =>
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryStatusPage />
        </I18nextProvider>
      )

    it('offers neither Dispatched nor Picked up on a waiting delivery with an open offer and no rider holding it', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleDelivery,
          status: EnumDeliveryStatus.ASSIGNING_COURIER,
          matchedCourierId: 'courier-offered-1',
          courierId: null,
        },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(screen.queryByRole('option', { name: 'Dispatched' })).toBeNull()
      expect(screen.queryByRole('option', { name: 'Picked up' })).toBeNull()
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Accepted'])
    })

    it('offers neither Dispatched nor Picked up in Greek on an accepted delivery whose courierId is empty', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ACCEPTED, matchedCourierId: null, courierId: '' },
        isLoading: false,
      })

      renderGreek()

      expect(screen.queryByText('Ο διανομέας ξεκίνησε')).toBeNull()
      expect(screen.queryByText('Παραλήφθηκε')).toBeNull()
      expect(screen.queryByRole('option')).toBeNull()
    })

    it('still offers Dispatched and Picked up once a rider holds the delivery', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ACCEPTED, courierId: 'courier-assigned-99' },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Dispatched', 'Picked up'])
    })

    it('never lists Canceled in the menu for any status, and shows the Cancel delivery button exactly where a cancel is possible', () => {
      // Every status the state machine can cancel from: all before drop off.
      const cancellable = [
        EnumDeliveryStatus.CREATED,
        EnumDeliveryStatus.ASSIGNING_COURIER,
        EnumDeliveryStatus.ACCEPTED,
        EnumDeliveryStatus.DISPATCHED,
        EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
        EnumDeliveryStatus.PICKED_UP,
        EnumDeliveryStatus.ON_THE_WAY,
        EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
      ]
      for (const status of Object.values(EnumDeliveryStatus)) {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleDelivery, status },
          isLoading: false,
        })
        const { unmount } = render(<DeliveryStatusPage />)
        expect(screen.queryByRole('option', { name: 'Canceled' })).toBeNull()
        const button = screen.queryByRole('button', { name: 'Cancel delivery' })
        expect({ status, cancelButton: button !== null }).toEqual({ status, cancelButton: cancellable.includes(status) })
        unmount()
      }
    })

    it('says "To cancel, say who asked for it:" beside the Cancel delivery button, in English and Greek', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ASSIGNING_COURIER, matchedCourierId: null, courierId: null },
        isLoading: false,
      })

      const { unmount } = render(<DeliveryStatusPage />)
      expect(screen.getByText('To cancel, say who asked for it:')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      unmount()

      renderGreek()
      expect(screen.getByText('Για ακύρωση, πείτε ποιος τη ζήτησε:')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' })).toBeInTheDocument()
      expect(screen.queryByRole('option', { name: 'Ακυρώθηκε' })).toBeNull()
    })

    it('on a waiting delivery where cancel is the only step, shows no menu, no submit and no "no change possible" line', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ASSIGNING_COURIER, matchedCourierId: null, courierId: null },
        isLoading: false,
      })

      const { unmount } = render(<DeliveryStatusPage />)
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Submit event' })).toBeNull()
      expect(screen.queryByText(/No status change is possible/)).toBeNull()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      unmount()

      renderGreek()
      expect(screen.queryByText(/Καμία αλλαγή κατάστασης/)).toBeNull()
      expect(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' })).toBeInTheDocument()
    })

    it('on a delivered order shows the "no change possible" line and no cancel, in English and Greek', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.DROPPED_OFF },
        isLoading: false,
      })

      const { unmount } = render(<DeliveryStatusPage />)
      expect(screen.getByText('No status change is possible from Dropped Off.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Cancel delivery' })).toBeNull()
      expect(screen.queryByText('To cancel, say who asked for it:')).toBeNull()
      unmount()

      renderGreek()
      expect(screen.getByText(/^Καμία αλλαγή κατάστασης δεν είναι δυνατή από/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Ακύρωση παραγγελίας' })).toBeNull()
      expect(screen.queryByText('Για ακύρωση, πείτε ποιος τη ζήτησε:')).toBeNull()
    })

    it('a cancel from this page goes through the dialog and always says who asked', async () => {
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'del-123', status: EnumDeliveryStatus.CANCELED }),
      })
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ASSIGNING_COURIER, matchedCourierId: null, courierId: null },
        isLoading: false,
      })

      render(<DeliveryStatusPage />)

      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      expect(screen.getByText('Who asked for the cancellation?')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('radio', { name: 'The restaurant' }))
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'del-123',
          eventType: EnumDeliveryEventType.CANCELED,
          cancelledBy: 'RESTAURANT',
        })
      })
      expect(mockSubmitDeliveryEvent).toHaveBeenCalledTimes(1)
    })

    it('words the server\'s ADMIN_STEP_NEEDS_RIDER refusal in English and Greek, not the raw message', async () => {
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            code: 'ADMIN_STEP_NEEDS_RIDER',
            message: 'Raw server sentence that must not override the translation',
          }),
      })
      // The page loaded with a rider; the rider handed it back before the admin's step reached the server.
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleDelivery, status: EnumDeliveryStatus.ACCEPTED, courierId: 'courier-assigned-99' },
        isLoading: false,
      })

      const { unmount } = render(<DeliveryStatusPage />)
      fireEvent.click(screen.getByText('Dispatched'))
      fireEvent.click(screen.getByRole('button', { name: 'Submit event' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Submit failed',
          description: 'This step needs a rider on the delivery. Give it to a rider first.',
          variant: 'destructive',
        })
      })
      unmount()
      mockToast.mockClear()

      renderGreek()
      fireEvent.click(screen.getByText('Ο διανομέας ξεκίνησε'))
      fireEvent.click(screen.getByRole('button', { name: 'Καταχώριση συμβάντος' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Η καταχώριση απέτυχε',
          description: 'Αυτό το βήμα χρειάζεται διανομέα στην παραγγελία. Δώστε την πρώτα σε έναν διανομέα.',
          variant: 'destructive',
        })
      })

      confirmSpy.mockRestore()
    })
  })

  describe('a delivery whose customer is erased (spec 0078, AC-5)', () => {
    // A status that still offers steps, so what hides them is the erasing and nothing else.
    const erased = { ...sampleDelivery, dropoffName: '', customerErasedAt: new Date('2026-12-16T02:40:00.000Z') }

    it('says so in place of the name and offers no status change and no cancel', () => {
      const { unmount } = render(<DeliveryStatusPage />)
      // The same delivery with its customer still held does offer both.
      expect(screen.getByRole('button', { name: 'Submit event' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      unmount()

      mockUseGetDeliveryQuery.mockReturnValue({ data: erased, isLoading: false })
      render(<DeliveryStatusPage />)
      expect(screen.getByText('Customer').closest('label')).toHaveTextContent('Customer details erased')
      expect(screen.queryByRole('option')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Submit event' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Cancel delivery' })).toBeNull()
    })

    it('says so in Greek', () => {
      mockUseGetDeliveryQuery.mockReturnValue({ data: erased, isLoading: false })
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryStatusPage />
        </I18nextProvider>
      )
      expect(screen.getByText('Τα στοιχεία του πελάτη διαγράφηκαν')).toBeInTheDocument()
    })
  })

  // Row 285: the page used to read customerName, which no server ever fills, so the customer was always blank.
  describe("the customer's name (row 285)", () => {
    function renderWith(fields: Record<string, unknown>, language: 'en' | 'el') {
      mockUseGetDeliveryQuery.mockReturnValue({ data: { ...sampleDelivery, ...fields }, isLoading: false })
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryStatusPage />
        </I18nextProvider>
      )
    }
    // The whole line, label and value, so nothing extra can hide beside the name.
    const customerLine = (label: string) => screen.getByText(label).closest('label')?.textContent

    it.each([
      ['en', 'Customer'],
      ['el', 'Πελάτης'],
    ] as const)('is the drop off name, shown once (%s)', (language, label) => {
      // The old field, filled on purpose: nothing may read it.
      renderWith({ customerName: 'Old Field' }, language)
      expect(customerLine(label)).toBe(`${label}Nikos Galis`)
      expect((document.body.textContent ?? '').split('Nikos Galis')).toHaveLength(2)
      expect(document.body.textContent).not.toContain('Old Field')
    })

    it.each([
      ['en', 'Customer', 'Customer details erased'],
      ['el', 'Πελάτης', 'Τα στοιχεία του πελάτη διαγράφηκαν'],
    ] as const)('gives way to the erased wording once erased (%s)', (language, label, erasedWording) => {
      renderWith({ dropoffName: '', customerErasedAt: new Date('2026-12-16T02:40:00.000Z') }, language)
      expect(customerLine(label)).toBe(`${label}${erasedWording}`)
    })

    it.each([
      ['empty', ''],
      ['null', null],
      ['missing', undefined],
    ])('a name that is %s shows a dash, never a blank, "undefined" or "null"', (_case, nothing) => {
      renderWith({ dropoffName: nothing }, 'en')
      expect(customerLine('Customer')).toBe('Customer—')
      expect(document.body.textContent).not.toMatch(/undefined|null/)
    })
  })
})
