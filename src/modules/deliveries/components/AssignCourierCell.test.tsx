import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import {
  AssignCourierCell,
  isDeliveryAwaitingCourierAssignment,
} from './AssignCourierCell'
import { DeliveryAdminDtoStatusEnum } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { useAssignDeliveryToCourierMutation } from '@/api/deliveriesApi'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import { Toaster } from '../../../admin-web-components'
import { BOX_OVER_CAPACITY_WARNING_ID } from './BoxOverCapacityWarning'

// Mock Radix Select primitive using React Context so SelectItems update state in JSDOM tests
jest.mock('@radix-ui/react-select', () => {
  const MockReact = require('react') as typeof import('react')
  const SelectContext = MockReact.createContext<{
    onValueChange?: (v: string) => void
    disabled?: boolean
  }>({})
  return {
    Root: ({ children, onValueChange, disabled }: any) => (
      <SelectContext.Provider value={{ onValueChange, disabled }}>
        <div data-testid="radix-select-root">{children}</div>
      </SelectContext.Provider>
    ),
    Trigger: ({ children, disabled, ...props }: any) => {
      const { disabled: rootDisabled } = MockReact.useContext(SelectContext)
      return (
        <button
          type="button"
          role="combobox"
          disabled={disabled ?? rootDisabled}
          {...props}
        >
          {children}
        </button>
      )
    },
    Value: ({ placeholder, children }: any) => <span>{children || placeholder}</span>,
    Icon: ({ children }: any) => <span>{children}</span>,
    Portal: ({ children }: any) => <div>{children}</div>,
    Content: ({ children }: any) => <div>{children}</div>,
    Viewport: ({ children }: any) => <div>{children}</div>,
    Item: ({ children, value, disabled, ...props }: any) => {
      const { onValueChange } = MockReact.useContext(SelectContext)
      return (
        <div
          role="option"
          // Mirror real Radix SelectPrimitive.Item: mark disabled options and ignore clicks on them.
          aria-disabled={disabled ? 'true' : undefined}
          data-disabled={disabled ? '' : undefined}
          onClick={() => {
            if (!disabled && onValueChange) onValueChange(value)
          }}
          {...props}
        >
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

const mockAssignCourierUnwrap = jest.fn()
const mockAssignCourier = jest.fn(() => ({ unwrap: mockAssignCourierUnwrap }))

// Row 369: the dialog asks whether dispatch is stopped. `data` undefined is "not read"; tests change it.
let mockStops: { data?: { current: unknown }; isError?: boolean } = {}
const mockStopsQuery = jest.fn((_arg?: unknown, _options?: unknown) => mockStops)
beforeEach(() => {
  mockStops = {}
})
jest.mock('../../../api/dispatchStopApi', () => ({
  useGetDispatchStopsQuery: (arg: unknown, options: unknown) => mockStopsQuery(arg, options),
}))

jest.mock('../../../api/deliveriesApi', () => ({
  useAssignDeliveryToCourierMutation: jest.fn(),
}))

jest.mock('../../../api/couriersApi', () => ({
  useGetAllCouriersQuery: jest.fn(),
}))

const mockUseAssignDeliveryToCourierMutation = useAssignDeliveryToCourierMutation as jest.Mock
const mockUseGetAllCouriersQuery = useGetAllCouriersQuery as jest.Mock

describe('AssignCourierCell (spec 0034, AC-4, AC-5)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAssignCourierUnwrap.mockResolvedValue({})
    mockUseAssignDeliveryToCourierMutation.mockReturnValue([
      mockAssignCourier,
      { isLoading: false },
    ])
    mockUseGetAllCouriersQuery.mockReturnValue({
      data: [
        { id: 'c-1', firstName: 'Alice', lastName: 'Courier', user: { name: 'Alice Courier' } },
        { id: 'c-2', firstName: 'Bob', lastName: 'Courier', user: { name: 'Bob Courier' } },
      ],
      isLoading: false,
    })
  })

  describe('isDeliveryAwaitingCourierAssignment unit logic', () => {
    it('returns true only when status is ASSIGNING_COURIER and courierId is falsy', () => {
      expect(
        isDeliveryAwaitingCourierAssignment({
          id: 'del-1',
          status: DeliveryAdminDtoStatusEnum.AssigningCourier,
          courierId: null,
        })
      ).toBe(true)

      expect(
        isDeliveryAwaitingCourierAssignment({
          id: 'del-2',
          status: DeliveryAdminDtoStatusEnum.AssigningCourier,
          courierId: 'already-assigned',
        })
      ).toBe(false)

      expect(
        isDeliveryAwaitingCourierAssignment({
          id: 'del-3',
          status: DeliveryAdminDtoStatusEnum.Accepted,
          courierId: null,
        })
      ).toBe(false)
    })
  })

  it('renders "Assign Courier" button directly from row fields without fetching full delivery first', () => {
    // Narrowed Pick<DeliveryAdminDto, 'id' | 'status' | 'courierId'>
    const partialDelivery = {
      id: 'del-board-1',
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
    }

    render(<AssignCourierCell delivery={partialDelivery} />)

    const assignButton = screen.getByRole('button', { name: /Assign Courier/i })
    expect(assignButton).toBeInTheDocument()

    // Query for couriers is skipped while dialog is closed, and refreshes when opened
    expect(mockUseGetAllCouriersQuery).toHaveBeenCalledWith(undefined, {
      skip: true,
      refetchOnMountOrArgChange: true,
    })
  })

  it('clicking Assign Courier opens the dialog and triggers a fresh couriers query (skip: false)', () => {
    const partialDelivery = {
      id: 'del-board-2',
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
    }

    render(<AssignCourierCell delivery={partialDelivery} />)

    const assignButton = screen.getByRole('button', { name: /Assign Courier/i })
    fireEvent.click(assignButton)

    // Dialog title is visible
    expect(screen.getByRole('heading', { name: /Assign courier/i })).toBeInTheDocument()

    // Query now executed with skip: false and refetchOnMountOrArgChange: true
    expect(mockUseGetAllCouriersQuery).toHaveBeenCalledWith(undefined, {
      skip: false,
      refetchOnMountOrArgChange: true,
    })
  })

  it('renders nothing if delivery is not awaiting assignment', () => {
    const assignedDelivery = {
      id: 'del-board-3',
      status: DeliveryAdminDtoStatusEnum.Accepted,
      courierId: 'courier-1',
    }

    const { container } = render(<AssignCourierCell delivery={assignedDelivery} />)
    expect(container.firstChild).toBeNull()
  })

  // Spec 0051 (cross check 14, row 108 review ruling: "Deactivated riders in the assign and reassign
  // pickers"): the picker leaves a deactivated rider out. The backend refuses them anyway, so listing one
  // only offers the admin a choice that cannot work.
  describe('a deactivated rider is never a choice (spec 0051, row 108 review)', () => {
    const delivery = {
      id: 'del-deactivated-1',
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
    }
    const optionTexts = () => screen.queryAllByRole('option').map((el) => el.textContent ?? '')

    it('lists the active riders and leaves out every rider with deactivatedAt set', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-1', firstName: 'Alice', lastName: 'Courier', deactivatedAt: null },
          { id: 'c-gone', firstName: 'Dimitris', lastName: 'Left', phoneNumber: '+306900000001', deactivatedAt: new Date('2026-11-20T09:00:00Z') },
          { id: 'c-2', firstName: 'Bob', lastName: 'Courier' },
          { id: 'c-gone-2', firstName: 'Katerina', lastName: 'Gone', deactivatedAt: new Date('2026-01-05T09:00:00Z') },
        ],
        isLoading: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const options = optionTexts()
      expect(options).toHaveLength(2)
      expect(options.some((t) => t.includes('Alice Courier'))).toBe(true)
      expect(options.some((t) => t.includes('Bob Courier'))).toBe(true)
      expect(screen.queryByText(/Dimitris Left/)).toBeNull()
      expect(screen.queryByText(/Katerina Gone/)).toBeNull()
      expect(screen.queryByText(/\+306900000001/)).toBeNull()
    })

    it('a rider reactivated since (deactivatedAt null) is listed and can be assigned', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-back', firstName: 'Maria', lastName: 'Back', deactivatedAt: null },
          { id: 'c-gone', firstName: 'Dimitris', lastName: 'Left', deactivatedAt: new Date('2026-11-20T09:00:00Z') },
        ],
        isLoading: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      fireEvent.click(screen.getByText(/Maria Back/))
      fireEvent.click(screen.getByRole('button', { name: 'Assign courier' }))

      await waitFor(() => expect(mockAssignCourier).toHaveBeenCalledTimes(1))
      expect(mockAssignCourier).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-deactivated-1', courierId: 'c-back' })
      )
    })

    it('when every rider is deactivated, there is nobody to choose', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-gone', firstName: 'Dimitris', lastName: 'Left', deactivatedAt: new Date('2026-11-20T09:00:00Z') },
        ],
        isLoading: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      expect(optionTexts()).toEqual([])
      expect(screen.queryByText(/Dimitris Left/)).toBeNull()
    })
  })

  describe('over capacity warning and confirm step (spec 0043, AC-6, AC-8)', () => {
    const delivery = {
      id: 'del-board-409',
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
    }

    it('after 409 BOX_OVER_CAPACITY for rider A: warning names numbers, confirm button stays disabled until tick box is ticked, then sends confirmOverCapacity true (spec 0043, AC-6, AC-8)', async () => {
      mockAssignCourierUnwrap.mockRejectedValueOnce({
        code: 'BOX_OVER_CAPACITY',
        heldUnits: 50,
        deliveryUnits: 60,
      })

      render(<AssignCourierCell delivery={delivery} />)

      // Open dialog
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      expect(screen.getByRole('heading', { name: /Assign courier/i })).toBeInTheDocument()

      // Select Courier Alice (c-1)
      fireEvent.click(screen.getByText(/Alice Courier/))

      // Initial submit button says "Assign courier"
      const submitButton = screen.getByRole('button', { name: 'Assign courier' })
      expect(submitButton).toBeInTheDocument()

      // First click: sends confirmOverCapacity: false
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockAssignCourier).toHaveBeenCalledWith({
          deliveryId: 'del-board-409',
          courierId: 'c-1',
          confirmOverCapacity: false,
        })
      })

      // Dialog stays open
      expect(screen.getByRole('heading', { name: /Assign courier/i })).toBeInTheDocument()

      // Warning alert is displayed with held, order and total units
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent("This would overfill the rider's box.")
      expect(alert).toHaveTextContent(
        'They already hold 50 of 100 box units, and this order takes 60: 110 in all.'
      )

      // Button now reads "Assign anyway" and is disabled until tick box is ticked
      const confirmButton = screen.getByRole('button', { name: 'Assign anyway' })
      expect(confirmButton).toBeDisabled()

      // Tick the confirmation checkbox
      const checkbox = screen.getByRole('checkbox', {
        name: /I checked with the rider that this order fits/i,
      })
      fireEvent.click(checkbox)
      expect(checkbox).toBeChecked()

      // Confirm button is now enabled
      expect(confirmButton).not.toBeDisabled()

      // Second attempt succeeds with confirmOverCapacity: true for rider A
      mockAssignCourierUnwrap.mockResolvedValueOnce({})
      fireEvent.click(confirmButton)

      await waitFor(() => {
        expect(mockAssignCourier).toHaveBeenLastCalledWith({
          deliveryId: 'del-board-409',
          courierId: 'c-1',
          confirmOverCapacity: true,
        })
      })

      // On success, dialog closes
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: /Assign courier/i })).toBeNull()
      })
    })

    it('choosing rider B after A warning hides the warning and the next press sends confirmOverCapacity false for B', async () => {
      mockAssignCourierUnwrap.mockRejectedValueOnce({
        code: 'BOX_OVER_CAPACITY',
        heldUnits: 50,
        deliveryUnits: 60,
      })

      render(<AssignCourierCell delivery={delivery} />)

      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      fireEvent.click(screen.getByText(/Alice Courier/))
      fireEvent.click(screen.getByRole('button', { name: 'Assign courier' }))

      // Warning is displayed
      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Assign anyway' })).toBeInTheDocument()

      // User selects a different rider (Courier Bob, c-2)
      fireEvent.click(screen.getByText(/Bob Courier/))

      // Warning alert disappears and button reverts to "Assign courier"
      expect(screen.queryByRole('alert')).toBeNull()
      const submitButton = screen.getByRole('button', { name: 'Assign courier' })
      expect(submitButton).toBeInTheDocument()
      expect(submitButton).not.toBeDisabled()

      // Next press sends confirmOverCapacity: false for rider B
      mockAssignCourierUnwrap.mockResolvedValueOnce({})
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockAssignCourier).toHaveBeenLastCalledWith({
          deliveryId: 'del-board-409',
          courierId: 'c-2',
          confirmOverCapacity: false,
        })
      })
    })

    it('the rider select is disabled while the request is in flight (spec 0043, review fix)', () => {
      // Simulate in-flight mutation
      mockUseAssignDeliveryToCourierMutation.mockReturnValue([
        mockAssignCourier,
        { isLoading: true },
      ])

      render(<AssignCourierCell delivery={delivery} />)

      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const selectTrigger = screen.getByRole('combobox')
      expect(selectTrigger).toBeDisabled()
    })

    it('a 409 that arrives while rider A is chosen never confirms for anyone without the tick (spec 0043, review fix)', async () => {
      mockAssignCourierUnwrap.mockRejectedValueOnce({
        code: 'BOX_OVER_CAPACITY',
        heldUnits: 50,
        deliveryUnits: 60,
      })

      render(<AssignCourierCell delivery={delivery} />)

      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      fireEvent.click(screen.getByText(/Alice Courier/))
      fireEvent.click(screen.getByRole('button', { name: 'Assign courier' }))

      await screen.findByRole('alert')
      const confirmButton = screen.getByRole('button', { name: 'Assign anyway' })

      // Without the tick, button is disabled
      expect(confirmButton).toBeDisabled()
      const checkbox = screen.getByRole('checkbox', {
        name: /I checked with the rider that this order fits/i,
      })
      expect(checkbox).not.toBeChecked()

      // Attempting to click disabled confirm button does not dispatch mutation
      fireEvent.click(confirmButton)
      expect(mockAssignCourier).toHaveBeenCalledTimes(1)
    })

    it('Cancel then reopen shows no warning and the first press sends confirmOverCapacity false (spec 0043, review fix)', async () => {
      mockAssignCourierUnwrap.mockRejectedValueOnce({
        code: 'BOX_OVER_CAPACITY',
        heldUnits: 50,
        deliveryUnits: 60,
      })

      render(<AssignCourierCell delivery={delivery} />)

      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      fireEvent.click(screen.getByText(/Alice Courier/))
      fireEvent.click(screen.getByRole('button', { name: 'Assign courier' }))

      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Assign anyway' })).toBeInTheDocument()

      // Click Cancel
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: /Assign courier/i })).toBeNull()
      })

      // Reopen dialog
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      expect(screen.getByRole('heading', { name: /Assign courier/i })).toBeInTheDocument()

      // Warning alert is not shown on reopen
      expect(screen.queryByRole('alert')).toBeNull()

      // Choose rider A again
      fireEvent.click(screen.getByText(/Alice Courier/))

      // Button is "Assign courier", not "Assign anyway"
      const submitButton = screen.getByRole('button', { name: 'Assign courier' })
      expect(submitButton).toBeInTheDocument()

      // Pressing it sends confirmOverCapacity: false
      mockAssignCourierUnwrap.mockResolvedValueOnce({})
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockAssignCourier).toHaveBeenLastCalledWith({
          deliveryId: 'del-board-409',
          courierId: 'c-1',
          confirmOverCapacity: false,
        })
      })
    })

    it('the confirm button is described by the warning only while the warning shows (spec 0043, review fix)', async () => {
      mockAssignCourierUnwrap.mockRejectedValueOnce({
        code: 'BOX_OVER_CAPACITY',
        heldUnits: 50,
        deliveryUnits: 60,
      })

      render(<AssignCourierCell delivery={delivery} />)

      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      fireEvent.click(screen.getByText(/Alice Courier/))

      const submitButton = screen.getByRole('button', { name: 'Assign courier' })
      expect(submitButton).not.toHaveAttribute('aria-describedby')

      fireEvent.click(submitButton)

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveAttribute('id', BOX_OVER_CAPACITY_WARNING_ID)

      const confirmButton = screen.getByRole('button', { name: 'Assign anyway' })
      expect(confirmButton).toHaveAttribute('aria-describedby', BOX_OVER_CAPACITY_WARNING_ID)

      // Changing rider clears aria-describedby
      fireEvent.click(screen.getByText(/Bob Courier/))
      const submitButtonB = screen.getByRole('button', { name: 'Assign courier' })
      expect(submitButtonB).not.toHaveAttribute('aria-describedby')
    })

    it('shows toast and does NOT show box warning on any other error', async () => {
      mockAssignCourierUnwrap.mockRejectedValueOnce(new Error('Network error'))

      render(
        <>
          <Toaster />
          <AssignCourierCell delivery={delivery} />
        </>
      )

      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))
      fireEvent.click(screen.getByText(/Alice Courier/))
      fireEvent.click(screen.getByRole('button', { name: 'Assign courier' }))

      // Shows error toast, keeps dialog open, and no box warning is shown
      expect(await screen.findByText('Assignment failed')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByRole('button', { name: 'Assign courier' })).toBeInTheDocument()
    })
  })

  // Row 219: the hand offer picker shows each rider's status, orders riders who can take the job
  // first (Online, then Last Call, then Offline), disables Offline riders, asks for a fresh list
  // when opened, and keeps the select locked while that list is fetching.
  describe('rider status, ordering, offline blocking, and fresh list on open (row 219)', () => {
    const delivery = {
      id: 'del-hand-offer-219',
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
    }

    it('shows each rider status in English (Online, Last Call, Offline)', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-on', firstName: 'Eleni', lastName: 'Georgiou', phoneNumber: '+306922222222', status: 'ONLINE' },
          { id: 'c-lc', firstName: 'Yannis', lastName: 'Dimitriou', phoneNumber: '+306933333333', status: 'LAST_CALL' },
          // Edge case: no phone number should still show the status without a dangling separator.
          { id: 'c-off', firstName: 'Kostas', lastName: 'Petrou', phoneNumber: null, status: 'OFFLINE' },
        ],
        isLoading: false,
        isFetching: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const texts = screen.getAllByRole('option').map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Eleni Georgiou · +306922222222 · Online',
        'Yannis Dimitriou · +306933333333 · Last Call',
        'Kostas Petrou · Offline',
      ])
    })

    it('shows each rider status in Greek (Σε σύνδεση, Τελευταία παραγγελία, Εκτός σύνδεσης)', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-on', firstName: 'Eleni', lastName: 'Georgiou', phoneNumber: '+306922222222', status: 'ONLINE' },
          { id: 'c-lc', firstName: 'Yannis', lastName: 'Dimitriou', phoneNumber: '+306933333333', status: 'LAST_CALL' },
          { id: 'c-off', firstName: 'Kostas', lastName: 'Petrou', phoneNumber: null, status: 'OFFLINE' },
        ],
        isLoading: false,
        isFetching: false,
      })

      // Wrap in I18nextProvider with a Greek instance so status labels render in Greek (jest.setup.js uses en).
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <AssignCourierCell delivery={delivery} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Ανάθεση διανομέα' }))

      const texts = screen.getAllByRole('option').map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Eleni Georgiou · +306922222222 · Σε σύνδεση',
        'Yannis Dimitriou · +306933333333 · Τελευταία παραγγελία',
        'Kostas Petrou · Εκτός σύνδεσης',
      ])
    })

    it('orders riders Online, then Last Call, then Offline while keeping original order within each group', () => {
      // Scrambled order with two riders per status proves both grouping and tie preservation.
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'off-1', firstName: 'Offline', lastName: 'First', status: 'OFFLINE' },
          { id: 'lc-1', firstName: 'LastCall', lastName: 'First', status: 'LAST_CALL' },
          { id: 'on-1', firstName: 'Online', lastName: 'First', status: 'ONLINE' },
          { id: 'off-2', firstName: 'Offline', lastName: 'Second', status: 'OFFLINE' },
          { id: 'on-2', firstName: 'Online', lastName: 'Second', status: 'ONLINE' },
          { id: 'lc-2', firstName: 'LastCall', lastName: 'Second', status: 'LAST_CALL' },
        ],
        isLoading: false,
        isFetching: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const texts = screen.getAllByRole('option').map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Online First · Online',
        'Online Second · Online',
        'LastCall First · Last Call',
        'LastCall Second · Last Call',
        'Offline First · Offline',
        'Offline Second · Offline',
      ])
    })

    it('disables Offline riders so they cannot be chosen or submitted, while Online and Last Call riders can', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-off', firstName: 'Kostas', lastName: 'Offline', status: 'OFFLINE' },
          { id: 'c-on', firstName: 'Eleni', lastName: 'Online', status: 'ONLINE' },
          { id: 'c-lc', firstName: 'Yannis', lastName: 'LastCall', status: 'LAST_CALL' },
        ],
        isLoading: false,
        isFetching: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const options = screen.getAllByRole('option')
      expect(options).toHaveLength(3)
      const onlineOption = options[0]!
      const lastCallOption = options[1]!
      const offlineOption = options[2]!

      expect(onlineOption).not.toHaveAttribute('aria-disabled', 'true')
      expect(onlineOption).not.toHaveAttribute('data-disabled')
      expect(lastCallOption).not.toHaveAttribute('aria-disabled', 'true')
      expect(lastCallOption).not.toHaveAttribute('data-disabled')
      expect(offlineOption).toHaveAttribute('aria-disabled', 'true')
      expect(offlineOption).toHaveAttribute('data-disabled', '')

      // Clicking the Offline rider must not select them or unlock submit.
      fireEvent.click(offlineOption)
      const submitButton = within(screen.getByRole('dialog')).getByRole('button', { name: 'Assign courier' })
      expect(submitButton).toBeDisabled()
      fireEvent.click(submitButton)
      expect(mockAssignCourier).not.toHaveBeenCalled()

      // Choosing the Online rider enables submit and sends their id.
      fireEvent.click(onlineOption)
      expect(submitButton).not.toBeDisabled()
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockAssignCourier).toHaveBeenCalledTimes(1)
        expect(mockAssignCourier).toHaveBeenCalledWith({
          deliveryId: 'del-hand-offer-219',
          courierId: 'c-on',
          confirmOverCapacity: false,
        })
      })
    })

    it('allows choosing and submitting a Last Call rider, and clicking an Offline rider afterward does not overwrite the choice', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-lc', firstName: 'Yannis', lastName: 'LastCall', status: 'LAST_CALL' },
          { id: 'c-off', firstName: 'Kostas', lastName: 'Offline', status: 'OFFLINE' },
        ],
        isLoading: false,
        isFetching: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const options = screen.getAllByRole('option')
      expect(options).toHaveLength(2)
      fireEvent.click(options[0]!)
      fireEvent.click(options[1]!)

      const submitButton = within(screen.getByRole('dialog')).getByRole('button', { name: 'Assign courier' })
      expect(submitButton).not.toBeDisabled()
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockAssignCourier).toHaveBeenCalledTimes(1)
        expect(mockAssignCourier).toHaveBeenCalledWith({
          deliveryId: 'del-hand-offer-219',
          courierId: 'c-lc',
          confirmOverCapacity: false,
        })
      })
    })

    it('keeps the rider select disabled while the fresh list is fetching even when cached riders exist', () => {
      // Cached riders are already present (`isLoading: false`), while `isFetching: true` means the fresh list is in flight.
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-on', firstName: 'Eleni', lastName: 'Online', status: 'ONLINE' },
        ],
        isLoading: false,
        isFetching: true,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      const selectTrigger = screen.getByRole('combobox')
      expect(selectTrigger).toBeDisabled()
      expect(selectTrigger).toHaveTextContent('Loading…')
    })

    it('enables the rider select once the fresh list finishes fetching', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-on', firstName: 'Eleni', lastName: 'Online', status: 'ONLINE' },
        ],
        isLoading: false,
        isFetching: false,
      })

      render(<AssignCourierCell delivery={delivery} />)
      fireEvent.click(screen.getByRole('button', { name: /Assign Courier/i }))

      expect(screen.getByRole('combobox')).not.toBeDisabled()
    })

    it('shows the Greek sentence when the server refuses a hand offer with 409 RIDER_OFFLINE', async () => {
      const englishServerMessage = 'This rider is Offline, so they cannot be given a job.'
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c-on', firstName: 'Eleni', lastName: 'Online', status: 'ONLINE' },
        ],
        isLoading: false,
        isFetching: false,
      })
      mockAssignCourierUnwrap.mockRejectedValueOnce({
        statusCode: 409,
        code: 'RIDER_OFFLINE',
        message: englishServerMessage,
      })

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <Toaster />
          <AssignCourierCell delivery={delivery} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Ανάθεση διανομέα' }))
      const dialog = screen.getByRole('dialog')

      const options = screen.getAllByRole('option')
      expect(options).toHaveLength(1)
      fireEvent.click(options[0]!)
      fireEvent.click(within(dialog).getByRole('button', { name: 'Ανάθεση διανομέα' }))

      expect(
        await screen.findByText('Ο διανομέας είναι εκτός σύνδεσης, οπότε δεν μπορεί να πάρει δουλειά.')
      ).toBeInTheDocument()
      expect(screen.queryByText(englishServerMessage)).toBeNull()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
  })
})

// Row 369: the dialog says in plain words what happens, and that it cannot be done during a dispatch stop.
describe('the Assign dialog says what really happens (row 369)', () => {
  const delivery = {
    id: 'cmy1bdo7a01adnp8ns3gpabc12',
    status: DeliveryAdminDtoStatusEnum.AssigningCourier,
    courierId: null,
  }
  const WORDS = {
    en: {
      open: 'Assign Courier',
      confirm: 'Assign courier',
      body: 'Offers order pabc12 to the rider you choose, who still has to accept it. If it is already offered to them, this accepts it for them.',
      stopped: 'Not available now, dispatch is stopped.',
    },
    el: {
      open: 'Ανάθεση διανομέα',
      confirm: 'Ανάθεση διανομέα',
      body: 'Προτείνει την παραγγελία pabc12 στον διανομέα που θα επιλέξετε, ο οποίος πρέπει να την αποδεχτεί. Αν του έχει ήδη προταθεί, την αποδέχεστε εσείς για εκείνον.',
      stopped: 'Δεν γίνεται τώρα, οι διανομές έχουν σταματήσει.',
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    ;(useAssignDeliveryToCourierMutation as jest.Mock).mockReturnValue([mockAssignCourier, { isLoading: false }])
    ;(useGetAllCouriersQuery as jest.Mock).mockReturnValue({
      data: [{ id: 'c-1', firstName: 'Alice', lastName: 'Courier', status: 'ONLINE' }],
      isLoading: false,
      isFetching: false,
    })
  })

  const openAndChoose = (language: 'en' | 'el') => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <AssignCourierCell delivery={delivery} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${WORDS[language].open}$`, 'i') }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('option'))
    const confirm = within(dialog).getByRole('button', { name: WORDS[language].confirm })
    return { dialog, confirm }
  }

  it.each(['en', 'el'] as const)('%s: names the order by its 6 character code, with no event name and no full id', (language) => {
    const { dialog } = openAndChoose(language)

    expect(within(dialog).getByText(WORDS[language].body)).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent(delivery.id)
    expect(dialog).not.toHaveTextContent(/ACCEPTED|submit-event|opencourier|συμβάν/)
  })

  it.each(['en', 'el'] as const)('%s: during a dispatch stop it says so and the button stays off with a rider chosen', (language) => {
    mockStops = { data: { current: { id: 'stop-1' } } }

    const { dialog, confirm } = openAndChoose(language)

    expect(within(dialog).getByRole('status')).toHaveTextContent(WORDS[language].stopped)
    expect(confirm).toBeDisabled()
    // A screen reader reads the reason with the disabled button.
    expect(confirm).toHaveAccessibleDescription(WORDS[language].stopped)
    fireEvent.click(confirm)
    expect(mockAssignCourier).not.toHaveBeenCalled()
  })

  it.each([
    ['there is no stop', { data: { current: null } }],
    ['the stop could not be read', {}],
    ['the last read failed, though an older answer says stopped', { data: { current: { id: 'stop-1' } }, isError: true }],
  ])('when %s the button works and nothing says stopped', (_name, stops) => {
    mockStops = stops

    const { dialog, confirm } = openAndChoose('en')

    expect(dialog).not.toHaveTextContent(WORDS.en.stopped)
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)
    expect(mockAssignCourier).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['en', 'Sent to the rider'],
    ['el', 'Στάλθηκε στον διανομέα'],
  ] as const)('%s: after it works the notice says it was sent to the rider', async (language, words) => {
    mockAssignCourierUnwrap.mockResolvedValueOnce({})
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <Toaster />
        <AssignCourierCell delivery={delivery} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${WORDS[language].open}$`, 'i') }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('option'))
    fireEvent.click(within(dialog).getByRole('button', { name: WORDS[language].confirm }))

    // The toast store outlives a test, so an element found at once may be an earlier toast being replaced: ask again.
    await waitFor(() => expect(screen.getByText(words)).toBeInTheDocument())
  })

  it.each([
    ['en', 'It may not have gone through. Look at the order again.'],
    ['el', 'Μπορεί να μην έγινε. Δείτε ξανά την παραγγελία.'],
  ] as const)('%s: the hint under a failure is in plain words', (language, hint) => {
    expect(createI18n(language).t('deliveries.assign.failedHint')).toBe(hint)
  })

  it('asks about the stop only while open, then again every 30 s', () => {
    render(<AssignCourierCell delivery={delivery} />)
    expect(mockStopsQuery).toHaveBeenLastCalledWith(undefined, expect.objectContaining({ skip: true }))

    cleanup()
    openAndChoose('en')

    expect(mockStopsQuery).toHaveBeenLastCalledWith(
      undefined,
      expect.objectContaining({ skip: false, pollingInterval: 30_000, refetchOnMountOrArgChange: true })
    )
  })
})

// Row 387: the two hand offer refusals reach the Assign dialog in the admin's language.
describe('AssignCourierCell words the hand offer refusals (row 387)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseAssignDeliveryToCourierMutation.mockReturnValue([mockAssignCourier, { isLoading: false }])
    mockUseGetAllCouriersQuery.mockReturnValue({
      data: [{ id: 'c-1', firstName: 'Alice', lastName: 'Courier', user: { name: 'Alice Courier' } }],
      isLoading: false,
    })
  })

  it.each([
    ['el', 'ORDER_HAS_RIDER'],
    ['el', 'ORDER_CHANGED_WHILE_OFFERING'],
    ['en', 'ORDER_HAS_RIDER'],
  ] as const)('%s: %s', async (language, code) => {
    const i18n = createI18n(language)
    const sentence = i18n.t(`server.error.${code}`)
    expect(sentence).not.toContain('server.error')
    if (language === 'el') expect(sentence).toMatch(/[Α-Ωα-ω]/)
    mockAssignCourierUnwrap.mockRejectedValue({ statusCode: 409, code, message: 'raw server English' })
    render(
      <I18nextProvider i18n={i18n}>
        <Toaster />
        <AssignCourierCell
          delivery={{ id: 'del-387', status: DeliveryAdminDtoStatusEnum.AssigningCourier, courierId: null }}
        />
      </I18nextProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: i18n.t('deliveries.assign.button') }))
    fireEvent.click(screen.getByText(/Alice Courier/))
    fireEvent.click(screen.getByRole('button', { name: i18n.t('deliveries.assign.button') }))

    expect((await screen.findAllByText(sentence)).length).toBeGreaterThan(0)
    expect(document.body).not.toHaveTextContent('raw server English')
  })
})
