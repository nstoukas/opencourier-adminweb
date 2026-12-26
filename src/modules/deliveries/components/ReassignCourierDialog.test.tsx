import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import {
  ReassignCourierDialog,
  canReassignDelivery,
} from './ReassignCourierDialog'
import { Toaster } from '../../../admin-web-components'
import type { DeliveryAdminDto } from '../../../backend-admin-sdk'
import { EnumDeliveryStatus } from '../../../shared-types'
import { createI18n } from '../../../i18n/createI18n'
import { useReassignDeliveryMutation } from '../../../api/deliveriesApi'
import { useGetAllCouriersQuery } from '../../../api/couriersApi'
import { useGetDispatchSettingsQuery } from '../../../api/configApi'
import { BOX_OVER_CAPACITY_WARNING_ID } from './BoxOverCapacityWarning'

// Mock Radix Select primitive using React Context so deep SelectItems update state in JSDOM tests
jest.mock('@radix-ui/react-select', () => {
  // `as typeof import('react')` because a bare require() is untyped, and an untyped call
  // cannot take the type argument used on createContext below (TS2347).
  const React = require('react') as typeof import('react')
  const SelectContext = React.createContext<{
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
      const { disabled: rootDisabled } = React.useContext(SelectContext)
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
      const { onValueChange } = React.useContext(SelectContext)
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

// The Radix UI JSDOM polyfills this suite needs now live in jest.setup.js.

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
  useReassignDeliveryMutation: jest.fn(),
}))

jest.mock('../../../api/couriersApi', () => ({
  useGetAllCouriersQuery: jest.fn(),
}))

jest.mock('../../../api/configApi', () => ({
  useGetDispatchSettingsQuery: jest.fn(),
}))

const mockReassignDeliveryMutation = jest.fn()
const mockUseReassignDeliveryMutation = useReassignDeliveryMutation as jest.Mock
const mockUseGetAllCouriersQuery = useGetAllCouriersQuery as jest.Mock
const mockUseGetDispatchSettingsQuery = useGetDispatchSettingsQuery as jest.Mock

const sampleCouriers = [
  { id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos', phoneNumber: '+306911111111' },
  { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', phoneNumber: '+306922222222' },
  { id: 'c3', firstName: 'Yannis', lastName: 'Dimitriou', phoneNumber: '+306933333333' },
]

const sampleDelivery = {
  id: 'd1',
  orderReference: 'ORD-100',
  status: EnumDeliveryStatus.DISPATCHED as any,
  courierId: 'c1',
  totalCompensation: 800,
  currencyCode: 'EUR',
  pickupAddress: null as any,
  dropoffAddress: null as any,
  createdAt: new Date(),
} as unknown as DeliveryAdminDto

describe('ReassignCourierDialog component', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseReassignDeliveryMutation.mockReturnValue([
      mockReassignDeliveryMutation,
      { isLoading: false },
    ])
    mockUseGetAllCouriersQuery.mockReturnValue({
      data: sampleCouriers,
      isLoading: false,
    })
    mockUseGetDispatchSettingsQuery.mockReturnValue({
      data: {
        reassignmentPayoutPolicies: {
          FULL: 100,
          HALF: 50,
        },
        reassignmentPayoutDefaultPolicy: 'HALF',
      },
      isLoading: false,
    })
  })

  describe('canReassignDelivery helper', () => {
    it('evaluates truth table correctly across all delivery statuses and courierId presence', () => {
      const allowedStatuses = [
        EnumDeliveryStatus.ACCEPTED,
        EnumDeliveryStatus.DISPATCHED,
        EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
        EnumDeliveryStatus.PICKED_UP,
        EnumDeliveryStatus.ON_THE_WAY,
        EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
      ]

      const forbiddenStatuses = [
        EnumDeliveryStatus.CREATED,
        EnumDeliveryStatus.ASSIGNING_COURIER, // ASSIGNING_COURIER is handled by AssignCourierCell
        EnumDeliveryStatus.DROPPED_OFF,
        EnumDeliveryStatus.CANCELED,
        EnumDeliveryStatus.FAILED,
      ]

      allowedStatuses.forEach((status) => {
        const testDelivery = { ...sampleDelivery, status: status as any, courierId: 'c1' }
        expect(canReassignDelivery(testDelivery)).toBe(true)
      })

      forbiddenStatuses.forEach((status) => {
        const testDelivery = { ...sampleDelivery, status: status as any, courierId: 'c1' }
        expect(canReassignDelivery(testDelivery)).toBe(false)
      })

      // Must be false if courierId is missing/null even on ACCEPTED status
      const noCourierDelivery = { ...sampleDelivery, status: EnumDeliveryStatus.ACCEPTED as any, courierId: null }
      expect(canReassignDelivery(noCourierDelivery)).toBe(false)
    })
  })

  it('renders nothing when canReassignDelivery returns false', () => {
    const unassignableDelivery = {
      ...sampleDelivery,
      status: EnumDeliveryStatus.ASSIGNING_COURIER as any,
    }
    const { container } = render(<ReassignCourierDialog delivery={unassignableDelivery} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders policy options per custom config keys and preselects default on open', async () => {
    mockUseGetDispatchSettingsQuery.mockReturnValue({
      data: {
        reassignmentPayoutPolicies: {
          CUSTOM_POLICY_A: 80,
          CUSTOM_POLICY_B: 40,
        },
        reassignmentPayoutDefaultPolicy: 'CUSTOM_POLICY_B',
      },
      isLoading: false,
    })

    render(<ReassignCourierDialog delivery={sampleDelivery} />)
    const trigger = screen.getByRole('button', { name: /reassign rider/i })
    fireEvent.click(trigger)

    expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()
    // Row 255: a co-op policy written as a code reads as words.
    expect(screen.getByText(/^Custom policy b — 40% of piece-rate \(default\)/)).toBeInTheDocument()
    expect(screen.queryByText(/CUSTOM_POLICY_B/)).toBeNull()
  })

  // Row 255 (Done when: "every code worded"): the built in pay policies read in words in both languages, and the
  // one chosen is still sent by its stored name.
  describe('pay policy names in words (row 255)', () => {
    beforeEach(() => {
      mockUseGetDispatchSettingsQuery.mockReturnValue({
        data: {
          reassignmentPayoutPolicies: { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50, NO_COMPENSATION: 0 },
          reassignmentPayoutDefaultPolicy: 'FULL_COMPENSATION',
        },
        isLoading: false,
      })
    })

    it('in English: "Full compensation — 100% of piece-rate (default)", never the code', async () => {
      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText(/^Full compensation — 100% of piece-rate \(default\)/)).toBeInTheDocument()
      expect(within(dialog).getByText(/^Half compensation — 50% of piece-rate/)).toBeInTheDocument()
      expect(within(dialog).getByText(/^No compensation — 0% of piece-rate/)).toBeInTheDocument()
      expect(dialog.textContent).not.toMatch(/FULL_COMPENSATION|HALF_COMPENSATION|NO_COMPENSATION/)
    })

    it('in Greek: «Πλήρης αποζημίωση — 100% της αμοιβής ανά παράδοση (προεπιλογή)»', async () => {
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <ReassignCourierDialog delivery={sampleDelivery} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Αλλαγή διανομέα' }))
      const dialog = await screen.findByRole('dialog')
      expect(
        within(dialog).getByText(/^Πλήρης αποζημίωση — 100% της αμοιβής ανά παράδοση \(προεπιλογή\)/)
      ).toBeInTheDocument()
      expect(within(dialog).getByText(/^Μισή αποζημίωση — 50% της αμοιβής ανά παράδοση/)).toBeInTheDocument()
      expect(within(dialog).getByText(/^Καμία αποζημίωση — 0% της αμοιβής ανά παράδοση/)).toBeInTheDocument()
      expect(dialog.textContent).not.toMatch(/FULL_COMPENSATION|HALF_COMPENSATION|NO_COMPENSATION/)
    })

    it('choosing a worded policy still sends its stored name', async () => {
      mockReassignDeliveryMutation.mockReturnValue({ unwrap: () => Promise.resolve(sampleDelivery) })
      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      const dialog = await screen.findByRole('dialog')
      fireEvent.click(within(dialog).getByText(/Eleni Georgiou/))
      fireEvent.click(within(dialog).getByText(/^Half compensation — 50% of piece-rate/))
      fireEvent.click(within(dialog).getByRole('button', { name: /reassign rider/i }))
      await waitFor(() =>
        expect(mockReassignDeliveryMutation).toHaveBeenCalledWith(
          expect.objectContaining({ courierId: 'c2', payoutPolicy: 'HALF_COMPENSATION' })
        )
      )
    })
  })

  it('contains no free-text amount input field', async () => {
    render(<ReassignCourierDialog delivery={sampleDelivery} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

    expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/amount/i)).toBeNull()
    expect(screen.queryByLabelText(/payout amount/i)).toBeNull()
    expect(screen.queryByLabelText(/compensation amount/i)).toBeNull()
  })

  it('discloses compensation amount using delivery currencyCode (EUR) and not a hard-coded $', async () => {
    render(<ReassignCourierDialog delivery={sampleDelivery} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

    expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()
    // 800 cents * 50% = 400 cents => €4.00
    expect(screen.getByText('€4.00')).toBeInTheDocument()
    expect(screen.queryByText(/\$4\.00/i)).toBeNull()
  })

  it('excludes the current assigned courier from replacement rider options', async () => {
    render(<ReassignCourierDialog delivery={sampleDelivery} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

    expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()
    expect(screen.getByText(/Eleni Georgiou/)).toBeInTheDocument()
    expect(screen.getByText(/Yannis Dimitriou/)).toBeInTheDocument()
    // c1 (Nikos) is only in current rider text, not in select options
    const optionElements = screen.getAllByRole('option')
    const optionTexts = optionElements.map((el) => el.textContent)
    expect(optionTexts.some((t) => t?.includes('Nikos Papadopoulos'))).toBe(false)
  })

  // Spec 0051 (cross check 14, row 108 review ruling: "Deactivated riders in the assign and reassign
  // pickers"): the picker leaves a deactivated rider out. The backend refuses them anyway.
  describe('a deactivated rider is never a replacement (spec 0051, row 108 review)', () => {
    const optionTexts = () => screen.queryAllByRole('option').map((el) => el.textContent ?? '')

    it('lists the active riders and leaves out every rider with deactivatedAt set', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          ...sampleCouriers,
          { id: 'c4', firstName: 'Dimitris', lastName: 'Left', phoneNumber: '+306944444444', deactivatedAt: new Date('2026-11-20T09:00:00Z') },
          { id: 'c5', firstName: 'Maria', lastName: 'Back', phoneNumber: '+306955555555', deactivatedAt: null },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const options = optionTexts()
      expect(options.some((t) => t.includes('Eleni Georgiou'))).toBe(true)
      expect(options.some((t) => t.includes('Yannis Dimitriou'))).toBe(true)
      expect(options.some((t) => t.includes('Maria Back'))).toBe(true)
      expect(options.some((t) => t.includes('Dimitris Left'))).toBe(false)
      expect(screen.queryByText(/Dimitris Left/)).toBeNull()
      expect(screen.queryByText(/\+306944444444/)).toBeNull()
    })

    it('the rider who holds the job is still left out too, deactivated or not', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', deactivatedAt: new Date('2026-11-20T09:00:00Z') },
          { id: 'c3', firstName: 'Yannis', lastName: 'Dimitriou' },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const riders = optionTexts().filter((t) => /Papadopoulos|Georgiou|Dimitriou/.test(t))
      expect(riders).toHaveLength(1)
      expect(riders[0]).toContain('Yannis Dimitriou')
    })

    it('a deactivated rider cannot be sent as the new rider: only an active one is submitted', async () => {
      mockReassignDeliveryMutation.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          ...sampleCouriers,
          { id: 'c4', firstName: 'Dimitris', lastName: 'Left', deactivatedAt: new Date('2026-11-20T09:00:00Z') },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      expect(screen.queryByText(/Dimitris Left/)).toBeNull()
      fireEvent.click(screen.getByText(/Eleni Georgiou/))
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      await waitFor(() => expect(mockReassignDeliveryMutation).toHaveBeenCalledTimes(1))
      expect(JSON.stringify(mockReassignDeliveryMutation.mock.calls[0])).toContain('c2')
      expect(JSON.stringify(mockReassignDeliveryMutation.mock.calls[0])).not.toContain('c4')
    })
  })

  it('disables submit button and shows error when instance config has invalid policy percentage', async () => {
    mockUseGetDispatchSettingsQuery.mockReturnValue({
      data: {
        reassignmentPayoutPolicies: { BAD: 150 },
        reassignmentPayoutDefaultPolicy: 'BAD',
      },
      isLoading: false,
    })

    render(<ReassignCourierDialog delivery={sampleDelivery} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

    expect(await screen.findByText(/invalid percentage 150/i)).toBeInTheDocument()
    const submitBtn = screen.getByRole('button', { name: /reassign rider/i })
    expect(submitBtn).toBeDisabled()
    expect(mockReassignDeliveryMutation).not.toHaveBeenCalled()
  })

  it('submits exact payload and does not trigger native window.confirm on happy path', async () => {
    const confirmSpy = jest.spyOn(window, 'confirm').mockImplementation(() => true)
    mockReassignDeliveryMutation.mockReturnValue({
      unwrap: () => Promise.resolve({ ...sampleDelivery, courierId: 'c2' }),
    })

    render(<ReassignCourierDialog delivery={sampleDelivery} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

    expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

    // Pick replacement rider c2 (Eleni)
    const option = screen.getByText(/Eleni Georgiou/)
    fireEvent.click(option)

    // Fill note
    const noteInput = screen.getByLabelText(/reason — recorded on the deliveryevent/i)
    fireEvent.change(noteInput, { target: { value: 'moped broke down' } })

    // Click submit in dialog footer
    const submitButton = screen.getByRole('button', { name: /reassign rider/i })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(mockReassignDeliveryMutation).toHaveBeenCalledTimes(1)
      expect(mockReassignDeliveryMutation).toHaveBeenCalledWith({
        deliveryId: 'd1',
        courierId: 'c2',
        payoutPolicy: 'HALF',
        message: 'moped broke down',
        confirmOverCapacity: false,
      })
    })

    // Assert window.confirm was not called
    expect(confirmSpy).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('shows error toast and keeps dialog open when backend mutation fails', async () => {
    mockReassignDeliveryMutation.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 400, message: 'Delivery is already assigned to this courier' }),
    })

    render(
      <>
        <Toaster />
        <ReassignCourierDialog delivery={sampleDelivery} />
      </>
    )
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

    expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

    const option = screen.getByText(/Eleni Georgiou/)
    fireEvent.click(option)

    const submitButton = screen.getByRole('button', { name: /reassign rider/i })
    fireEvent.click(submitButton)

    expect(await screen.findByText('Delivery is already assigned to this courier')).toBeInTheDocument()
    // Dialog remains open for retry
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  describe('over capacity warning and confirm step (spec 0043, AC-6, AC-8)', () => {
    it('after 409 BOX_OVER_CAPACITY for rider A: warning names numbers, confirm button stays disabled until tick box is ticked, then sends confirmOverCapacity true (spec 0043, AC-6, AC-8)', async () => {
      // First attempt fails with 409 BOX_OVER_CAPACITY
      mockReassignDeliveryMutation.mockReturnValueOnce({
        unwrap: () =>
          Promise.reject({
            code: 'BOX_OVER_CAPACITY',
            heldUnits: 40,
            deliveryUnits: 70,
          }),
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      // Select replacement rider c2 (Eleni)
      fireEvent.click(screen.getByText(/Eleni Georgiou/))

      const submitButton = screen.getByRole('button', { name: /reassign rider/i })
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockReassignDeliveryMutation).toHaveBeenCalledWith({
          deliveryId: 'd1',
          courierId: 'c2',
          payoutPolicy: 'HALF',
          message: undefined,
          confirmOverCapacity: false,
        })
      })

      // Dialog stays open
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // Alert is rendered with held, order and total units
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent("This would overfill the rider's box.")
      expect(alert).toHaveTextContent(
        'They already hold 40 of 100 box units, and this order takes 70: 110 in all.'
      )

      // Button now reads "Reassign anyway" and stays disabled until tick box is ticked
      const confirmButton = screen.getByRole('button', { name: /reassign anyway/i })
      expect(confirmButton).toBeDisabled()

      // Tick the confirmation checkbox
      const checkbox = screen.getByRole('checkbox', {
        name: /I checked with the rider that this order fits/i,
      })
      fireEvent.click(checkbox)
      expect(checkbox).toBeChecked()

      // Button is now enabled
      expect(confirmButton).not.toBeDisabled()

      // Second press succeeds with confirmOverCapacity: true for rider c2
      mockReassignDeliveryMutation.mockReturnValueOnce({
        unwrap: () => Promise.resolve({ ...sampleDelivery, courierId: 'c2' }),
      })
      fireEvent.click(confirmButton)

      await waitFor(() => {
        expect(mockReassignDeliveryMutation).toHaveBeenLastCalledWith({
          deliveryId: 'd1',
          courierId: 'c2',
          payoutPolicy: 'HALF',
          message: undefined,
          confirmOverCapacity: true,
        })
      })

      // Dialog closes on success
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
      })
    })

    it('choosing rider B after A warning hides the warning and the next press sends confirmOverCapacity false for B', async () => {
      mockReassignDeliveryMutation.mockReturnValueOnce({
        unwrap: () =>
          Promise.reject({
            code: 'BOX_OVER_CAPACITY',
            heldUnits: 40,
            deliveryUnits: 70,
          }),
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      fireEvent.click(screen.getByText(/Eleni Georgiou/))
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      // Warning alert is visible
      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /reassign anyway/i })).toBeInTheDocument()

      // Pick a different rider (c3, Yannis Dimitriou)
      fireEvent.click(screen.getByText(/Yannis Dimitriou/))

      // Warning alert disappears and button reverts to "Reassign rider"
      expect(screen.queryByRole('alert')).toBeNull()
      const submitButton = screen.getByRole('button', { name: /reassign rider/i })
      expect(submitButton).toBeInTheDocument()
      expect(submitButton).not.toBeDisabled()

      // Next press sends confirmOverCapacity: false for Yannis
      mockReassignDeliveryMutation.mockReturnValueOnce({
        unwrap: () => Promise.resolve({ ...sampleDelivery, courierId: 'c3' }),
      })
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockReassignDeliveryMutation).toHaveBeenLastCalledWith({
          deliveryId: 'd1',
          courierId: 'c3',
          payoutPolicy: 'HALF',
          message: undefined,
          confirmOverCapacity: false,
        })
      })
    })

    it('the rider select is disabled while the request is in flight (spec 0043, review fix)', async () => {
      mockUseReassignDeliveryMutation.mockReturnValue([
        mockReassignDeliveryMutation,
        { isLoading: true },
      ])

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const comboboxes = screen.getAllByRole('combobox')
      const riderSelect = comboboxes[0]
      expect(riderSelect).toBeDisabled()
    })

    it('a 409 that arrives while rider A is chosen never confirms for anyone without the tick (spec 0043, review fix)', async () => {
      mockReassignDeliveryMutation.mockReturnValueOnce({
        unwrap: () =>
          Promise.reject({
            code: 'BOX_OVER_CAPACITY',
            heldUnits: 40,
            deliveryUnits: 70,
          }),
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()
      fireEvent.click(screen.getByText(/Eleni Georgiou/))
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      await screen.findByRole('alert')
      const confirmButton = screen.getByRole('button', { name: /reassign anyway/i })

      // Without tick, button is disabled
      expect(confirmButton).toBeDisabled()
      const checkbox = screen.getByRole('checkbox', {
        name: /I checked with the rider that this order fits/i,
      })
      expect(checkbox).not.toBeChecked()

      // Attempting to click disabled confirm button does not dispatch mutation again
      fireEvent.click(confirmButton)
      expect(mockReassignDeliveryMutation).toHaveBeenCalledTimes(1)
    })

    it('the confirm button is described by the warning only while the warning shows (spec 0043, review fix)', async () => {
      mockReassignDeliveryMutation.mockReturnValueOnce({
        unwrap: () =>
          Promise.reject({
            code: 'BOX_OVER_CAPACITY',
            heldUnits: 40,
            deliveryUnits: 70,
          }),
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))

      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()
      fireEvent.click(screen.getByText(/Eleni Georgiou/))

      const submitButton = screen.getByRole('button', { name: /reassign rider/i })
      expect(submitButton).not.toHaveAttribute('aria-describedby')

      fireEvent.click(submitButton)

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveAttribute('id', BOX_OVER_CAPACITY_WARNING_ID)

      const confirmButton = screen.getByRole('button', { name: /reassign anyway/i })
      expect(confirmButton).toHaveAttribute('aria-describedby', BOX_OVER_CAPACITY_WARNING_ID)

      // Changing rider clears aria-describedby
      fireEvent.click(screen.getByText(/Yannis Dimitriou/))
      const submitButtonB = screen.getByRole('button', { name: /reassign rider/i })
      expect(submitButtonB).not.toHaveAttribute('aria-describedby')
    })
  })

  // Row 219: the Reassign picker shows each rider's status, lists riders who can take the job
  // first (Online, then Last Call, then Offline), blocks Offline riders, keeps deactivated riders
  // out, and shows Greek server refusal sentences for 409 RIDER_OFFLINE and COURIER_IN_SOS.
  describe('rider status, ordering, offline blocking, and server refusals (row 219)', () => {
    // Helper: return only the options from the first Select (the rider picker, not payout policy).
    const getRiderOptions = () => {
      const selectRoots = screen.getAllByTestId('radix-select-root')
      expect(selectRoots.length).toBeGreaterThan(0)
      return within(selectRoots[0]!).getAllByRole('option')
    }

    it('shows each rider status in English (Online, Last Call, Offline)', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos', phoneNumber: '+306911111111', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', phoneNumber: '+306922222222', status: 'ONLINE' },
          { id: 'c3', firstName: 'Yannis', lastName: 'Dimitriou', phoneNumber: '+306933333333', status: 'LAST_CALL' },
          // Edge case: no phone number should still show the status without a dangling separator.
          { id: 'c4', firstName: 'Kostas', lastName: 'Petrou', phoneNumber: null, status: 'OFFLINE' },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const texts = getRiderOptions().map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Eleni Georgiou · +306922222222 · Online',
        'Yannis Dimitriou · +306933333333 · Last Call',
        'Kostas Petrou · Offline',
      ])
    })

    it('shows each rider status in Greek (Σε σύνδεση, Τελευταία παραγγελία, Εκτός σύνδεσης)', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos', phoneNumber: '+306911111111', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', phoneNumber: '+306922222222', status: 'ONLINE' },
          { id: 'c3', firstName: 'Yannis', lastName: 'Dimitriou', phoneNumber: '+306933333333', status: 'LAST_CALL' },
          { id: 'c4', firstName: 'Kostas', lastName: 'Petrou', phoneNumber: null, status: 'OFFLINE' },
        ],
        isLoading: false,
      })

      // Wrap in I18nextProvider with a Greek instance so labels render in Greek (jest.setup.js uses en).
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <ReassignCourierDialog delivery={sampleDelivery} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Αλλαγή διανομέα' }))
      expect(await screen.findByRole('dialog')).toBeInTheDocument()

      const texts = getRiderOptions().map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Eleni Georgiou · +306922222222 · Σε σύνδεση',
        'Yannis Dimitriou · +306933333333 · Τελευταία παραγγελία',
        'Kostas Petrou · Εκτός σύνδεσης',
      ])
    })

    it('falls back to the raw status value and sorts it after Offline for an unknown future status', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos', status: 'ONLINE' },
          { id: 'c-unk', firstName: 'Spyros', lastName: 'Unknown', status: 'ON_BREAK' },
          { id: 'c-off', firstName: 'Kostas', lastName: 'Offline', status: 'OFFLINE' },
          { id: 'c-on', firstName: 'Eleni', lastName: 'Online', status: 'ONLINE' },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const texts = getRiderOptions().map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Eleni Online · Online',
        'Kostas Offline · Offline',
        'Spyros Unknown · ON_BREAK',
      ])
    })

    it('orders riders Online, then Last Call, then Offline while keeping original order within each group', async () => {
      // Deliberately scrambled input with two riders in each status to prove both grouping and tie order.
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'off1', firstName: 'Offline', lastName: 'First', status: 'OFFLINE' },
          { id: 'lc1', firstName: 'LastCall', lastName: 'First', status: 'LAST_CALL' },
          { id: 'on1', firstName: 'Online', lastName: 'First', status: 'ONLINE' },
          { id: 'off2', firstName: 'Offline', lastName: 'Second', status: 'OFFLINE' },
          { id: 'on2', firstName: 'Online', lastName: 'Second', status: 'ONLINE' },
          { id: 'lc2', firstName: 'LastCall', lastName: 'Second', status: 'LAST_CALL' },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const texts = getRiderOptions().map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Online First · Online',
        'Online Second · Online',
        'LastCall First · Last Call',
        'LastCall Second · Last Call',
        'Offline First · Offline',
        'Offline Second · Offline',
      ])
    })

    it('disables Offline riders so they cannot be chosen or submitted, while Online riders can', async () => {
      mockReassignDeliveryMutation.mockReturnValue({
        unwrap: () => Promise.resolve({ ...sampleDelivery, courierId: 'c-on' }),
      })
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c-off', firstName: 'Kostas', lastName: 'Offline', status: 'OFFLINE' },
          { id: 'c-on', firstName: 'Eleni', lastName: 'Online', status: 'ONLINE' },
          { id: 'c-lc', firstName: 'Yannis', lastName: 'LastCall', status: 'LAST_CALL' },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const options = getRiderOptions()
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
      const submitButton = within(screen.getByRole('dialog')).getByRole('button', { name: /reassign rider/i })
      expect(submitButton).toBeDisabled()
      fireEvent.click(submitButton)
      expect(mockReassignDeliveryMutation).not.toHaveBeenCalled()

      // Choosing the Online rider enables submit and sends their id.
      fireEvent.click(onlineOption)
      expect(submitButton).not.toBeDisabled()
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockReassignDeliveryMutation).toHaveBeenCalledTimes(1)
        expect(mockReassignDeliveryMutation).toHaveBeenCalledWith({
          deliveryId: 'd1',
          courierId: 'c-on',
          payoutPolicy: 'HALF',
          message: undefined,
          confirmOverCapacity: false,
        })
      })
    })

    it('allows choosing and submitting a Last Call rider, and clicking an Offline rider afterward does not overwrite the choice', async () => {
      mockReassignDeliveryMutation.mockReturnValue({
        unwrap: () => Promise.resolve({ ...sampleDelivery, courierId: 'c-lc' }),
      })
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c-lc', firstName: 'Yannis', lastName: 'LastCall', status: 'LAST_CALL' },
          { id: 'c-off', firstName: 'Kostas', lastName: 'Offline', status: 'OFFLINE' },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const options = getRiderOptions()
      expect(options).toHaveLength(2)
      const lastCallOption = options[0]!
      const offlineOption = options[1]!
      fireEvent.click(lastCallOption)
      // Clicking a disabled Offline rider after choosing Last Call must not replace the chosen rider.
      fireEvent.click(offlineOption)

      const submitButton = within(screen.getByRole('dialog')).getByRole('button', { name: /reassign rider/i })
      expect(submitButton).not.toBeDisabled()
      fireEvent.click(submitButton)

      await waitFor(() => {
        expect(mockReassignDeliveryMutation).toHaveBeenCalledTimes(1)
        expect(mockReassignDeliveryMutation).toHaveBeenCalledWith({
          deliveryId: 'd1',
          courierId: 'c-lc',
          payoutPolicy: 'HALF',
          message: undefined,
          confirmOverCapacity: false,
        })
      })
    })

    it('keeps deactivated riders out of the list even when their status is Online or Last Call', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE', deactivatedAt: null },
          { id: 'c-deact-on', firstName: 'Dimitris', lastName: 'DeactOnline', status: 'ONLINE', deactivatedAt: new Date('2026-12-01T10:00:00Z') },
          { id: 'c-deact-lc', firstName: 'Maria', lastName: 'DeactLastCall', status: 'LAST_CALL', deactivatedAt: new Date('2026-12-01T10:00:00Z') },
          { id: 'c-deact-off', firstName: 'Petros', lastName: 'DeactOffline', status: 'OFFLINE', deactivatedAt: new Date('2026-12-01T10:00:00Z') },
          { id: 'c-active-off', firstName: 'Kostas', lastName: 'ActiveOffline', status: 'OFFLINE', deactivatedAt: null },
          { id: 'c-active-on', firstName: 'Eleni', lastName: 'ActiveOnline', status: 'ONLINE', deactivatedAt: null },
        ],
        isLoading: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const texts = getRiderOptions().map((el) => el.textContent ?? '')
      expect(texts).toEqual([
        'Eleni ActiveOnline · Online',
        'Kostas ActiveOffline · Offline',
      ])
      expect(screen.queryByText(/DeactOnline/)).toBeNull()
      expect(screen.queryByText(/DeactLastCall/)).toBeNull()
      expect(screen.queryByText(/DeactOffline/)).toBeNull()
    })

    it('shows the Greek sentence when the server refuses with 409 RIDER_OFFLINE', async () => {
      const englishServerMessage = 'This rider is Offline, so they cannot be given a job.'
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', status: 'ONLINE' },
        ],
        isLoading: false,
      })
      // Race case: rider was Online when the dialog opened, then went Offline before submit.
      mockReassignDeliveryMutation.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 409,
            code: 'RIDER_OFFLINE',
            message: englishServerMessage,
          }),
      })

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <Toaster />
          <ReassignCourierDialog delivery={sampleDelivery} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Αλλαγή διανομέα' }))
      const dialog = await screen.findByRole('dialog')

      const options = getRiderOptions()
      expect(options).toHaveLength(1)
      fireEvent.click(options[0]!)
      fireEvent.click(within(dialog).getByRole('button', { name: 'Αλλαγή διανομέα' }))

      expect(
        await screen.findByText('Ο διανομέας είναι εκτός σύνδεσης, οπότε δεν μπορεί να πάρει δουλειά.')
      ).toBeInTheDocument()
      expect(screen.queryByText(englishServerMessage)).toBeNull()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('shows the Greek sentence when the server refuses with 409 COURIER_IN_SOS', async () => {
      const englishServerMessage = 'This rider has an active SOS and cannot be given a delivery until it ends.'
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', status: 'ONLINE' },
        ],
        isLoading: false,
      })
      mockReassignDeliveryMutation.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 409,
            code: 'COURIER_IN_SOS',
            message: englishServerMessage,
          }),
      })

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <Toaster />
          <ReassignCourierDialog delivery={sampleDelivery} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Αλλαγή διανομέα' }))
      const dialog = await screen.findByRole('dialog')

      const options = getRiderOptions()
      expect(options).toHaveLength(1)
      fireEvent.click(options[0]!)
      fireEvent.click(within(dialog).getByRole('button', { name: 'Αλλαγή διανομέα' }))

      expect(
        await screen.findByText('Ο διανομέας έχει ενεργό SOS και δεν μπορεί να πάρει παραγγελία μέχρι να λήξει.')
      ).toBeInTheDocument()
      expect(screen.queryByText(englishServerMessage)).toBeNull()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('resolves 409 RIDER_OFFLINE from English server resources instead of the raw fallback message', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', status: 'ONLINE' },
        ],
        isLoading: false,
      })
      mockReassignDeliveryMutation.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 409,
            code: 'RIDER_OFFLINE',
            message: 'Raw fallback that must not win over the code translation',
          }),
      })

      render(
        <>
          <Toaster />
          <ReassignCourierDialog delivery={sampleDelivery} />
        </>
      )
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      const dialog = await screen.findByRole('dialog')

      const options = getRiderOptions()
      expect(options).toHaveLength(1)
      fireEvent.click(options[0]!)
      fireEvent.click(within(dialog).getByRole('button', { name: /reassign rider/i }))

      expect(
        await screen.findByText('This rider is Offline, so they cannot be given a job.')
      ).toBeInTheDocument()
      expect(
        screen.queryByText('Raw fallback that must not win over the code translation')
      ).toBeNull()
    })

    it('asks for a fresh rider list on open (refetchOnMountOrArgChange: true)', async () => {
      render(<ReassignCourierDialog delivery={sampleDelivery} />)

      // While closed, the query stays skipped and already opts into fresh reads on open.
      expect(mockUseGetAllCouriersQuery).toHaveBeenCalledWith(undefined, {
        skip: true,
        refetchOnMountOrArgChange: true,
      })

      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      expect(mockUseGetAllCouriersQuery).toHaveBeenLastCalledWith(undefined, {
        skip: false,
        refetchOnMountOrArgChange: true,
      })
    })

    it('keeps the rider select disabled while the fresh rider list is fetching even if cached riders exist', async () => {
      // Cached riders are already in `data` and `isLoading` is false, while `isFetching` is true during refetch.
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', status: 'ONLINE' },
        ],
        isLoading: false,
        isFetching: true,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const selectRoots = screen.getAllByTestId('radix-select-root')
      expect(selectRoots.length).toBeGreaterThan(0)
      const riderCombobox = within(selectRoots[0]!).getByRole('combobox')
      expect(riderCombobox).toBeDisabled()
      expect(riderCombobox).toHaveTextContent('Loading riders…')
    })

    it('enables the rider select once the fresh rider list finishes fetching', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          { id: 'c1', firstName: 'Nikos', lastName: 'Current', status: 'ONLINE' },
          { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', status: 'ONLINE' },
        ],
        isLoading: false,
        isFetching: false,
      })

      render(<ReassignCourierDialog delivery={sampleDelivery} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      expect(await screen.findByText(/takes order \S+ from its rider/i)).toBeInTheDocument()

      const selectRoots = screen.getAllByTestId('radix-select-root')
      expect(selectRoots.length).toBeGreaterThan(0)
      const riderCombobox = within(selectRoots[0]!).getByRole('combobox')
      expect(riderCombobox).not.toBeDisabled()
    })
  })
})

// Row 369: the dialog says in plain words what happens, and that it cannot be done during a dispatch stop.
describe('the Reassign dialog says what really happens (row 369)', () => {
  const delivery = { ...sampleDelivery, id: 'cmy1bdo7a01adnp8ns3gpabc12' }
  const WORDS = {
    en: {
      button: /^reassign rider$/i,
      body: 'Takes order pabc12 from its rider and offers it to the one you choose, who still has to accept it. The first rider is paid by the policy below.',
      stopped: 'Not available now, dispatch is stopped.',
    },
    el: {
      button: /^αλλαγή διανομέα$/i,
      body: 'Παίρνει την παραγγελία pabc12 από τον διανομέα της και την προτείνει σε αυτόν που θα επιλέξετε, ο οποίος πρέπει να την αποδεχτεί. Ο πρώτος πληρώνεται με την πολιτική πιο κάτω.',
      stopped: 'Δεν γίνεται τώρα, οι διανομές έχουν σταματήσει.',
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseReassignDeliveryMutation.mockReturnValue([mockReassignDeliveryMutation, { isLoading: false }])
    mockReassignDeliveryMutation.mockReturnValue({ unwrap: () => Promise.resolve({}) })
    mockUseGetAllCouriersQuery.mockReturnValue({ data: sampleCouriers, isLoading: false })
    mockUseGetDispatchSettingsQuery.mockReturnValue({
      data: { reassignmentPayoutPolicies: { FULL: 100, HALF: 50 }, reassignmentPayoutDefaultPolicy: 'HALF' },
      isLoading: false,
    })
  })

  const openAndChoose = (language: 'en' | 'el') => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <ReassignCourierDialog delivery={delivery} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: WORDS[language].button }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('option', { name: /Eleni/ }))
    const confirm = within(dialog).getByRole('button', { name: WORDS[language].button })
    return { dialog, confirm }
  }

  it.each(['en', 'el'] as const)('%s: names the order by its 6 character code, with no full id', (language) => {
    const { dialog } = openAndChoose(language)

    expect(within(dialog).getByText(WORDS[language].body)).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent(delivery.id)
    expect(dialog).not.toHaveTextContent(/REASSIGNED|submit-event|opencourier/)
  })

  it.each(['en', 'el'] as const)('%s: during a dispatch stop it says so and the button stays off with a rider chosen', (language) => {
    mockStops = { data: { current: { id: 'stop-1' } } }

    const { dialog, confirm } = openAndChoose(language)

    expect(within(dialog).getByRole('status')).toHaveTextContent(WORDS[language].stopped)
    expect(confirm).toBeDisabled()
    // A screen reader reads the reason with the disabled button.
    expect(confirm).toHaveAccessibleDescription(WORDS[language].stopped)
    fireEvent.click(confirm)
    expect(mockReassignDeliveryMutation).not.toHaveBeenCalled()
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
    expect(mockReassignDeliveryMutation).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['en', /^Offered to the new rider\. Nikos Papadopoulos is paid €4\.00\.$/],
    ['el', /^Προτάθηκε στον νέο διανομέα\. Αποζημίωση για Nikos Papadopoulos: 4,00\s€$/],
  ] as const)('%s: after it works the notice says it was offered, and what the first rider is paid', async (language, words) => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <Toaster />
        <ReassignCourierDialog delivery={delivery} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: WORDS[language].button }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('option', { name: /Eleni/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: WORDS[language].button }))

    // The toast store outlives a test, so an element found at once may be an earlier toast being replaced: ask again.
    await waitFor(() => expect(screen.getByText(words)).toBeInTheDocument())
  })

  it('asks about the stop only while open, then again every 30 s', () => {
    render(<ReassignCourierDialog delivery={delivery} />)
    expect(mockStopsQuery).toHaveBeenLastCalledWith(undefined, expect.objectContaining({ skip: true }))

    cleanup()
    openAndChoose('en')

    expect(mockStopsQuery).toHaveBeenLastCalledWith(
      undefined,
      expect.objectContaining({ skip: false, pollingInterval: 30_000, refetchOnMountOrArgChange: true })
    )
  })
})

// Row 390: the Reassign list shows what the co-op calls each policy, and still sends the code.
describe('ReassignCourierDialog shows the saved policy names (row 390)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseReassignDeliveryMutation.mockReturnValue([mockReassignDeliveryMutation, { isLoading: false }])
    mockUseGetAllCouriersQuery.mockReturnValue({ data: sampleCouriers, isLoading: false })
    mockUseGetDispatchSettingsQuery.mockReturnValue({
      data: {
        reassignmentPayoutPolicies: { RAIN: 80 },
        reassignmentPayoutPolicyNames: { RAIN: { el: 'Βροχή', en: 'Downpour' } },
        reassignmentPayoutDefaultPolicy: 'RAIN',
      },
      isLoading: false,
    })
  })

  it.each([
    ['en', /reassign rider/i, /^Downpour — 80%/],
    ['el', 'Αλλαγή διανομέα', /^Βροχή — 80%/],
  ] as const)('in %s', async (language, trigger, option) => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <ReassignCourierDialog delivery={sampleDelivery} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: trigger }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(option)).toBeInTheDocument()
    expect(dialog.textContent).not.toMatch(/RAIN|Rain\b/)
  })
})

// Spec 0112 (AC-11): the co-op pays a dropped rider without the harsh weather supplement.
describe('ReassignCourierDialog payout preview without harsh weather supplement (spec 0112, AC-11)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseReassignDeliveryMutation.mockReturnValue([mockReassignDeliveryMutation, { isLoading: false }])
    mockUseGetAllCouriersQuery.mockReturnValue({ data: sampleCouriers, isLoading: false })
    mockUseGetDispatchSettingsQuery.mockReturnValue({
      data: {
        reassignmentPayoutPolicies: { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 },
        reassignmentPayoutDefaultPolicy: 'FULL_COMPENSATION',
      },
      isLoading: false,
    })
  })

  it('pay 580 with 97 supplement shows €4.83 at 100%, €2.42 at 50%, and the without-weather note', async () => {
    const withWeather = { ...sampleDelivery, totalCompensation: 580, weatherFee: 97 } as DeliveryAdminDto

    render(<ReassignCourierDialog delivery={withWeather} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
    const dialog = await screen.findByRole('dialog')

    // At 100%: 580 - 97 = 483 cents => €4.83.
    expect(within(dialog).getByText('€4.83')).toBeInTheDocument()
    expect(within(dialog).getByText(/100% of the €4\.83 piece-rate/)).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        'Without the harsh weather supplement (€0.97): the customer pays that to the rider who delivers the order.',
      ),
    ).toBeInTheDocument()

    // Switch to 50%: 483 * 50% = 241.5 => rounds up to 242 cents => €2.42.
    fireEvent.click(within(dialog).getByText(/^Half compensation — 50% of piece-rate/))
    expect(within(dialog).getByText('€2.42')).toBeInTheDocument()
    expect(within(dialog).getByText(/50% of the €4\.83 piece-rate/)).toBeInTheDocument()
  })

  it('shows the without-weather note in Greek as well (AC-21)', async () => {
    const withWeather = { ...sampleDelivery, totalCompensation: 580, weatherFee: 97 } as DeliveryAdminDto
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ReassignCourierDialog delivery={withWeather} />
      </I18nextProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Αλλαγή διανομέα' }))
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).getByText(/^4,83\s*€$/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Χωρίς την προσαύξηση κακοκαιρίας \(0,97\s*€\)/)).toBeInTheDocument()
  })

  it.each([
    ['0', { weatherFee: 0 }],
    ['null', { weatherFee: null }],
    ['missing', {}],
  ])('with weatherFee %s, shows full piece-rate as before and no supplement note', async (_label, extra) => {
    const plain = { ...sampleDelivery, totalCompensation: 580, ...extra } as DeliveryAdminDto
    render(<ReassignCourierDialog delivery={plain} />)
    fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).getByText('€5.80')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Without the harsh weather supplement/i)).toBeNull()
  })

  it('with no recorded pay (null or undefined), still says "no recorded piece-rate" even if weatherFee is set', async () => {
    for (const totalCompensation of [null, undefined]) {
      const noPay = { ...sampleDelivery, totalCompensation, weatherFee: 97 } as unknown as DeliveryAdminDto
      const { unmount } = render(<ReassignCourierDialog delivery={noPay} />)
      fireEvent.click(screen.getByRole('button', { name: /reassign rider/i }))
      const dialog = await screen.findByRole('dialog')

      expect(
        within(dialog).getByText('This Delivery has no recorded piece-rate, so the award is 0.'),
      ).toBeInTheDocument()
      expect(within(dialog).queryByText(/Without the harsh weather supplement/i)).toBeNull()
      unmount()
    }
  })
})
