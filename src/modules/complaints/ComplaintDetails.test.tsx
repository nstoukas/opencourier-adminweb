import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { ComplaintDetails } from './ComplaintDetails'
import type { ComplaintAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import {
  useGetComplaintQuery,
  useDecideComplaintMutation,
  useWithdrawComplaintMutation,
  useReplyForRiderMutation,
} from '@/api/complaintApi'

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      const query = href.query || {}
      for (const [key, value] of Object.entries(query)) {
        path = path.replace(`[${key}]`, String(value))
      }
      resolvedHref = path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

// Mock ComplaintPhoto
jest.mock('./ComplaintPhoto', () => ({
  ComplaintPhoto: ({ complaintId }: { complaintId: string }) => (
    <div data-testid={`complaint-photo-${complaintId}`}>Mock Photo Component</div>
  ),
}))

// Mock API hooks
jest.mock('../../api/complaintApi', () => ({
  useGetComplaintQuery: jest.fn(),
  useDecideComplaintMutation: jest.fn(),
  useWithdrawComplaintMutation: jest.fn(),
  useReplyForRiderMutation: jest.fn(),
}))

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const mockUseGetComplaintQuery = useGetComplaintQuery as jest.Mock
const mockUseDecideComplaintMutation = useDecideComplaintMutation as jest.Mock
const mockUseWithdrawComplaintMutation = useWithdrawComplaintMutation as jest.Mock
const mockUseReplyForRiderMutation = useReplyForRiderMutation as jest.Mock

describe('ComplaintDetails (spec 0052, AC-1, AC-5, AC-6, AC-7, AC-10; cross check 2)', () => {
  const mockDecide = jest.fn()
  const mockWithdraw = jest.fn()
  const mockReplyForRider = jest.fn()

  const baseComplaintAboutRider: ComplaintAdminDto = {
    id: 'cmp-201',
    delivery: { id: 'del-201', pickupName: 'Taverna Ouzeri', createdAt: '2026-11-20T12:00:00Z' },
    filedBy: 'RESTAURANT',
    filerName: 'Nikos Manager',
    filerCourierId: null,
    filerPartnerId: 'p-1',
    about: 'RIDER',
    aboutCourierId: 'c-33',
    aboutCourierName: 'Panos Moped',
    aboutCourierDeactivated: false,
    category: 'FOOD_DAMAGED',
    text: 'Soup spilled inside the food bag.',
    hasPhoto: false,
    status: 'AWAITING_REPLY',
    createdAt: '2026-11-20T12:30:00Z',
    riderReply: null,
    repliedAt: null,
    replyEnteredBy: null,
    replyEnteredForRider: false,
    finding: null,
    outcome: null,
    decidedAt: null,
    decidedBy: null,
    withdrawnReason: null,
    withdrawnAt: null,
    withdrawnBy: null,
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseDecideComplaintMutation.mockReturnValue([mockDecide, { isLoading: false }])
    mockUseWithdrawComplaintMutation.mockReturnValue([mockWithdraw, { isLoading: false }])
    mockUseReplyForRiderMutation.mockReturnValue([mockReplyForRider, { isLoading: false }])
  })

  it('renders loading state initially', () => {
    mockUseGetComplaintQuery.mockReturnValue({ currentData: undefined, isError: false })
    render(<ComplaintDetails complaintId="cmp-201" />)

    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Complaint' })).toBeInTheDocument()
  })

  it('renders error state when complaint fails to load', () => {
    mockUseGetComplaintQuery.mockReturnValue({ currentData: undefined, error: { statusCode: 500 }, isError: true })
    render(<ComplaintDetails complaintId="cmp-unknown" />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('The complaint could not be loaded.')
  })

  describe('Complaint about a rider awaiting reply (AC-3, AC-4, AC-5)', () => {
    beforeEach(() => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: baseComplaintAboutRider,
        isError: false,
      })
    })

    it('renders complaint heading, back link, details, and message', () => {
      render(<ComplaintDetails complaintId="cmp-201" />)

      expect(screen.getByRole('heading', { level: 1, name: 'Complaint: Food damaged' })).toBeInTheDocument()
      expect(screen.getAllByText("Waiting for the rider's reply").length).toBeGreaterThanOrEqual(1)
      // Spec 0100 (AC-1): the way back is the breadcrumb.
      const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
      expect(within(breadcrumb).getByRole('link', { name: 'Complaints' })).toHaveAttribute('href', '/complaints')

      // "The complaint" card
      const complaintCard = screen.getByTestId('complaint-text')
      expect(within(complaintCard).getByText('Soup spilled inside the food bag.')).toBeInTheDocument()
      expect(within(complaintCard).queryByTestId('complaint-photo-cmp-201')).toBeNull()

      // "Details" card
      const riderLink = screen.getByRole('link', { name: /Panos Moped/ })
      expect(riderLink).toHaveAttribute('href', '/couriers/c-33')
      expect(screen.getByRole('link', { name: /Taverna Ouzeri/ })).toHaveAttribute('href', '/deliveries/del-201')
    })

    it('shows waiting message in rider reply card while reply is pending (AC-4)', () => {
      render(<ComplaintDetails complaintId="cmp-201" />)

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(/Waiting for the rider's reply\. The rider was told in the app/)
      ).toBeInTheDocument()
    })

    it('disables "Record the decision" button and textarea while awaiting reply (AC-5 gate)', () => {
      render(<ComplaintDetails complaintId="cmp-201" />)

      const decideCard = screen.getByTestId('complaint-decision')
      // Spec 0075 (AC-5): the note box is labelled "Note", and the three findings are offered but locked too.
      const noteTextarea = within(decideCard).getByLabelText('Note')
      const decideButton = within(decideCard).getByRole('button', { name: 'Record the decision' })

      expect(noteTextarea).toBeDisabled()
      expect(decideButton).toBeDisabled()
      for (const radio of within(decideCard).getAllByRole('radio')) expect(radio).toBeDisabled()
      expect(
        within(decideCard).getByText(/Waiting for the rider's reply: a decision can be recorded once they have replied\./)
      ).toBeInTheDocument()
    })

    it('allows withdrawing complaint at any time with a reason (AC-5, cross check 6)', async () => {
      mockWithdraw.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'cmp-201', status: 'WITHDRAWN' }),
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const decideCard = screen.getByTestId('complaint-decision')
      const withdrawOpenButton = within(decideCard).getByRole('button', { name: 'Withdraw…' })
      fireEvent.click(withdrawOpenButton)

      // The withdrawal form appears
      const reasonInput = within(decideCard).getByLabelText('Why it is withdrawn')
      const withdrawButton = within(decideCard).getByRole('button', { name: 'Withdraw the complaint' })

      fireEvent.change(reasonInput, { target: { value: 'Restaurant discovered soup was packaged loosely.' } })

      // Clicking "Withdraw the complaint" opens confirmation dialog (row 83 review: value 4)
      fireEvent.click(withdrawButton)

      const dialog = screen.getByRole('alertdialog')
      expect(dialog).toBeInTheDocument()
      expect(within(dialog).getByText('Withdraw this complaint?')).toBeInTheDocument()
      expect(
        within(dialog).getByText(
          'It closes with no finding against anyone, and it cannot be reopened. The reason is shown to the rider and to whoever filed it.'
        )
      ).toBeInTheDocument()

      // Cancelling the dialog keeps the complaint open and does not call withdraw
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(mockWithdraw).not.toHaveBeenCalled()
      expect(screen.queryByRole('alertdialog')).toBeNull()

      // Clicking withdraw again and confirming in dialog calls the API
      fireEvent.click(withdrawButton)
      const confirmDialog = screen.getByRole('alertdialog')
      fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Withdraw the complaint' }))

      await waitFor(() => {
        expect(mockWithdraw).toHaveBeenCalledWith({
          id: 'cmp-201',
          reason: 'Restaurant discovered soup was packaged loosely.',
        })
        expect(mockToast).toHaveBeenCalledWith({ title: 'Complaint withdrawn.' })
      })
    })
  })

  describe('Deactivated rider reply by admin on phone (cross check 2)', () => {
    it('renders "Enter the reply for the rider" form when rider is deactivated and awaiting reply', async () => {
      const deactivatedRiderComplaint: ComplaintAdminDto = {
        ...baseComplaintAboutRider,
        aboutCourierDeactivated: true,
      }
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: deactivatedRiderComplaint,
        isError: false,
      })
      mockReplyForRider.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'cmp-201', status: 'OPEN' }),
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(/The rider's account is deactivated, so they cannot reply in the app\./)
      ).toBeInTheDocument()

      const replyInput = within(replyCard).getByLabelText('Enter the reply for the rider')
      const quickFillButton = within(replyCard).getByRole('button', { name: 'The rider could not reply' })

      // Click quick-fill button
      fireEvent.click(quickFillButton)
      expect(replyInput).toHaveValue('The rider could not reply.')

      // Click Save the reply
      const saveReplyButton = within(replyCard).getByRole('button', { name: 'Save the reply' })
      fireEvent.click(saveReplyButton)

      await waitFor(() => {
        expect(mockReplyForRider).toHaveBeenCalledWith({
          id: 'cmp-201',
          text: 'The rider could not reply.',
        })
        expect(mockToast).toHaveBeenCalledWith({ title: 'Reply saved.' })
      })
    })

    it('does NOT render reply entry form when rider is active (must reply in app)', () => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: { ...baseComplaintAboutRider, aboutCourierDeactivated: false },
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const replyCard = screen.getByTestId('complaint-reply')
      expect(within(replyCard).queryByLabelText('Enter the reply for the rider')).toBeNull()
    })
  })

  describe('Open complaint ready for decision (AC-5, AC-6)', () => {
    const openComplaintWithReply: ComplaintAdminDto = {
      ...baseComplaintAboutRider,
      status: 'OPEN',
      riderReply: 'The lid was already loose when the restaurant gave it to me.',
      repliedAt: '2026-11-20T13:00:00Z',
      replyEnteredBy: null,
      hasPhoto: true,
    }

    beforeEach(() => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: openComplaintWithReply,
        isError: false,
      })
    })

    it('renders rider reply from app and attached photo component (AC-4, AC-9)', () => {
      render(<ComplaintDetails complaintId="cmp-201" />)

      // Photo component is rendered
      expect(screen.getByTestId('complaint-photo-cmp-201')).toBeInTheDocument()

      // Reply is displayed
      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText('The lid was already loose when the restaurant gave it to me.')
      ).toBeInTheDocument()
      expect(within(replyCard).getByText(/From the rider, in the app/)).toBeInTheDocument()
    })

    it('enables decision recording once status is OPEN, and saves the finding with its note (AC-5, AC-6; spec 0075 AC-5)', async () => {
      mockDecide.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'cmp-201', status: 'DECIDED', finding: 'UPHELD', outcome: 'Lid not closed.' }),
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const decideCard = screen.getByTestId('complaint-decision')
      const noteTextarea = within(decideCard).getByLabelText('Note')
      const decideButton = within(decideCard).getByRole('button', { name: 'Record the decision' })

      expect(noteTextarea).toBeEnabled()
      expect(decideButton).toBeDisabled() // no finding chosen yet

      fireEvent.click(within(decideCard).getByRole('radio', { name: 'Upheld' }))
      expect(decideButton).toBeDisabled() // Upheld needs a note
      fireEvent.change(noteTextarea, { target: { value: '  Packaging issue noted; no deduction from rider.  ' } })
      expect(decideButton).toBeEnabled()

      // Clicking "Record the decision" opens confirmation dialog (row 83 review: value 4)
      fireEvent.click(decideButton)

      const dialog = screen.getByRole('alertdialog')
      expect(dialog).toBeInTheDocument()
      expect(within(dialog).getByText('Record this decision?')).toBeInTheDocument()
      // Base complaint filedBy is 'RESTAURANT', so description names both rider and filer, after the finding
      expect(
        within(dialog).getByText('Upheld. The rider and whoever filed it will see it, and it cannot be changed.')
      ).toBeInTheDocument()

      // Cancelling the dialog leaves complaint undecided
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(mockDecide).not.toHaveBeenCalled()
      expect(screen.queryByRole('alertdialog')).toBeNull()

      // Clicking record again and confirming calls the API, with the note trimmed
      fireEvent.click(decideButton)
      const confirmDialog = screen.getByRole('alertdialog')
      fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Record the decision' }))

      await waitFor(() => {
        expect(mockDecide).toHaveBeenCalledWith({
          id: 'cmp-201',
          finding: 'UPHELD',
          outcome: 'Packaging issue noted; no deduction from rider.',
        })
        expect(mockToast).toHaveBeenCalledWith({ title: 'Decision recorded.' })
      })
    })

    it('shows rider-specific confirmation dialog text when deciding a complaint filed by a rider', async () => {
      const riderFiledComplaint: ComplaintAdminDto = {
        ...openComplaintWithReply,
        filedBy: 'RIDER',
        filerCourierId: 'c-10',
        about: 'RESTAURANT',
        aboutCourierId: null,
      }
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: riderFiledComplaint,
        isError: false,
      })
      mockDecide.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'cmp-201', status: 'DECIDED', outcome: 'Resolved.' }),
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const decideCard = screen.getByTestId('complaint-decision')
      const noteTextarea = within(decideCard).getByLabelText('Note')
      const decideButton = within(decideCard).getByRole('button', { name: 'Record the decision' })

      fireEvent.click(within(decideCard).getByRole('radio', { name: 'Unclear' }))
      fireEvent.change(noteTextarea, { target: { value: 'Restaurant contacted regarding wait times.' } })
      fireEvent.click(decideButton)

      const dialog = screen.getByRole('alertdialog')
      expect(
        within(dialog).getByText('Unclear. The rider who filed it will see it, and it cannot be changed.')
      ).toBeInTheDocument()

      fireEvent.click(within(dialog).getByRole('button', { name: 'Record the decision' }))

      await waitFor(() => {
        expect(mockDecide).toHaveBeenCalledWith({
          id: 'cmp-201',
          finding: 'UNCLEAR',
          outcome: 'Restaurant contacted regarding wait times.',
        })
      })
    })
  })

  describe('Decided and Withdrawn status cards (AC-6, AC-10)', () => {
    it('renders recorded outcome, decidedAt, and decidedBy for DECIDED complaint', () => {
      const decidedComplaint: ComplaintAdminDto = {
        ...baseComplaintAboutRider,
        status: 'DECIDED',
        riderReply: 'Reply text',
        repliedAt: '2026-11-20T13:00:00Z',
        outcome: 'Warning issued to restaurant regarding fragile soup containers.',
        decidedAt: '2026-11-20T15:00:00Z',
        decidedBy: 'Admin Maria',
      }
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: decidedComplaint,
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const decideCard = screen.getByTestId('complaint-decision')
      expect(
        within(decideCard).getByText('Warning issued to restaurant regarding fragile soup containers.')
      ).toBeInTheDocument()
      expect(within(decideCard).getByText(/Decided .* by Admin Maria/)).toBeInTheDocument()
      // Form should not be rendered
      expect(within(decideCard).queryByRole('button', { name: 'Record the decision' })).toBeNull()
    })

    it('renders withdrawal text, reason, and admin for WITHDRAWN complaint', () => {
      const withdrawnComplaint: ComplaintAdminDto = {
        ...baseComplaintAboutRider,
        status: 'WITHDRAWN',
        withdrawnReason: 'Accidentally submitted wrong order.',
        withdrawnAt: '2026-11-20T14:00:00Z',
        withdrawnBy: 'Admin Giorgos',
      }
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: withdrawnComplaint,
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const decideCard = screen.getByTestId('complaint-decision')
      expect(within(decideCard).getByText('Withdrawn, with no finding against anyone.')).toBeInTheDocument()
      expect(within(decideCard).getByText('Accidentally submitted wrong order.')).toBeInTheDocument()
      expect(within(decideCard).getByText(/Withdrawn .* by Admin Giorgos/)).toBeInTheDocument()
    })
  })

  describe('Complaint about a Restaurant or Customer (cross check 5)', () => {
    it('does NOT render rider reply card for complaints about a restaurant', () => {
      const restaurantComplaint: ComplaintAdminDto = {
        ...baseComplaintAboutRider,
        about: 'RESTAURANT',
        aboutCourierId: null,
        aboutCourierName: null,
        status: 'OPEN',
      }
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: restaurantComplaint,
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      expect(screen.queryByTestId('complaint-reply')).toBeNull()
    })
  })

  describe('Reply attribution: rider in app vs admin on phone (row 126, spec 0052)', () => {
    const baseRepliedComplaint: ComplaintAdminDto = {
      ...baseComplaintAboutRider,
      status: 'OPEN',
      riderReply: 'The rider provided explanation over the phone.',
      repliedAt: '2026-11-20T14:00:00Z',
    }

    it('shows admin name when reply was entered by an active admin', () => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: {
          ...baseRepliedComplaint,
          replyEnteredForRider: true,
          replyEnteredBy: 'Admin Maria',
        },
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(
          /Entered from a phone call by Admin Maria \(the rider's account was deactivated\)/
        )
      ).toBeInTheDocument()
      expect(within(replyCard).queryByText(/a removed admin/)).toBeNull()
      expect(within(replyCard).queryByText(/From the rider, in the app/)).toBeNull()
    })

    it('shows "a removed admin" when replyEnteredForRider is true and admin was deleted (row 126, English)', () => {
      // Row 126: when an admin account is deleted, replyEnteredBy becomes null via onDelete: SetNull.
      // replyEnteredForRider remains true, so it must still read as entered by an admin ("a removed admin")
      // rather than misattributing to the rider.
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: {
          ...baseRepliedComplaint,
          replyEnteredForRider: true,
          replyEnteredBy: null,
        },
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(
          /Entered from a phone call by a removed admin \(the rider's account was deactivated\)/
        )
      ).toBeInTheDocument()
      // Bug check: must NOT fall back to "From the rider, in the app"
      expect(within(replyCard).queryByText(/From the rider, in the app/)).toBeNull()
    })

    it('shows "διαχειριστή που έχει αφαιρεθεί" when replyEnteredForRider is true and admin was deleted (row 126, Greek)', () => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: {
          ...baseRepliedComplaint,
          replyEnteredForRider: true,
          replyEnteredBy: null,
        },
        isError: false,
      })

      const i18nEl = createI18n('el')
      render(
        <I18nextProvider i18n={i18nEl}>
          <ComplaintDetails complaintId="cmp-201" />
        </I18nextProvider>
      )

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(
          /Καταχωρίστηκε από τηλεφώνημα από διαχειριστή που έχει αφαιρεθεί \(ο λογαριασμός του διανομέα είχε απενεργοποιηθεί\)/
        )
      ).toBeInTheDocument()
      // Bug check: must NOT fall back to Greek rider wording or English
      expect(within(replyCard).queryByText(/Από τον διανομέα, στην εφαρμογή/)).toBeNull()
      expect(within(replyCard).queryByText(/a removed admin/)).toBeNull()
    })

    it('shows rider wording when replyEnteredForRider is false and replyEnteredBy is null (English and Greek)', () => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: {
          ...baseRepliedComplaint,
          replyEnteredForRider: false,
          replyEnteredBy: null,
        },
        isError: false,
      })

      // English
      const { unmount } = render(<ComplaintDetails complaintId="cmp-201" />)
      const replyCardEn = screen.getByTestId('complaint-reply')
      expect(within(replyCardEn).getByText(/From the rider, in the app/)).toBeInTheDocument()
      expect(within(replyCardEn).queryByText(/Entered from a phone call by/)).toBeNull()
      expect(within(replyCardEn).queryByText(/a removed admin/)).toBeNull()
      unmount()

      // Greek
      const i18nEl = createI18n('el')
      render(
        <I18nextProvider i18n={i18nEl}>
          <ComplaintDetails complaintId="cmp-201" />
        </I18nextProvider>
      )
      const replyCardEl = screen.getByTestId('complaint-reply')
      expect(within(replyCardEl).getByText(/Από τον διανομέα, στην εφαρμογή/)).toBeInTheDocument()
      expect(within(replyCardEl).queryByText(/Καταχωρίστηκε από τηλεφώνημα από/)).toBeNull()
      expect(within(replyCardEl).queryByText(/διαχειριστή που έχει αφαιρεθεί/)).toBeNull()
    })

    it('shows admin name when replyEnteredBy is present even if replyEnteredForRider is false (backward compatibility)', () => {
      // Compatibility with older backends that send replyEnteredBy without setting replyEnteredForRider
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: {
          ...baseRepliedComplaint,
          replyEnteredForRider: false,
          replyEnteredBy: 'Admin Giorgos',
        },
        isError: false,
      })

      render(<ComplaintDetails complaintId="cmp-201" />)

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(
          /Entered from a phone call by Admin Giorgos \(the rider's account was deactivated\)/
        )
      ).toBeInTheDocument()
      expect(within(replyCard).queryByText(/From the rider, in the app/)).toBeNull()
    })

    it('shows admin name in Greek when reply was entered by a named admin', () => {
      mockUseGetComplaintQuery.mockReturnValue({
        currentData: {
          ...baseRepliedComplaint,
          replyEnteredForRider: true,
          replyEnteredBy: 'Admin Nikos',
        },
        isError: false,
      })

      const i18nEl = createI18n('el')
      render(
        <I18nextProvider i18n={i18nEl}>
          <ComplaintDetails complaintId="cmp-201" />
        </I18nextProvider>
      )

      const replyCard = screen.getByTestId('complaint-reply')
      expect(
        within(replyCard).getByText(
          /Καταχωρίστηκε από τηλεφώνημα από Admin Nikos \(ο λογαριασμός του διανομέα είχε απενεργοποιηθεί\)/
        )
      ).toBeInTheDocument()
      expect(within(replyCard).queryByText(/διαχειριστή που έχει αφαιρεθεί/)).toBeNull()
      expect(within(replyCard).queryByText(/Από τον διανομέα, στην εφαρμογή/)).toBeNull()
    })
  })

  // Spec 0075 (row 267, AC-5) and the review's rulings: the Decide form takes a coded finding (No fault,
  // Upheld, Unclear; Χωρίς υπαιτιότητα, Βάσιμη, Αδιευκρίνιστη) with nothing chosen at first, and a note
  // required only for Upheld. A decided complaint shows the finding word, then the note.
  describe('A coded finding on the decision (spec 0075, row 267)', () => {
    const openComplaint: ComplaintAdminDto = {
      ...baseComplaintAboutRider,
      status: 'OPEN',
      riderReply: 'The lid was already loose.',
      repliedAt: '2026-11-20T13:00:00Z',
    }

    const renderIn = (language: 'en' | 'el') =>
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <ComplaintDetails complaintId="cmp-201" />
        </I18nextProvider>
      )

    const showComplaint = (complaint: ComplaintAdminDto) =>
      mockUseGetComplaintQuery.mockReturnValue({ currentData: complaint, isError: false })

    const decideCard = () => screen.getByTestId('complaint-decision')

    beforeEach(() => {
      showComplaint(openComplaint)
      mockDecide.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'cmp-201', status: 'DECIDED' }) })
    })

    it.each([
      ['en', 'Finding', ['No fault', 'Upheld', 'Unclear'], 'Note', 'Outcome'],
      ['el', 'Εύρημα', ['Χωρίς υπαιτιότητα', 'Βάσιμη', 'Αδιευκρίνιστη'], 'Σημείωμα', 'Απόφαση'],
    ] as const)(
      '(%s) offers the three findings in order with nothing chosen, and a note box labelled Note, not Outcome',
      (language, findingWord, words, noteWord, oldWord) => {
        renderIn(language)

        const group = within(decideCard()).getByRole('group', { name: findingWord })
        const radios = within(group).getAllByRole('radio')
        expect(radios.map((radio) => radio.getAttribute('value'))).toEqual(['NO_FAULT', 'UPHELD', 'UNCLEAR'])
        words.forEach((word, index) => {
          expect(within(group).getByRole('radio', { name: word })).toBe(radios[index])
        })
        // Nothing is chosen at first: a default would invent a finding nobody chose.
        for (const radio of radios) expect(radio).not.toBeChecked()

        expect(within(decideCard()).getByLabelText(noteWord).tagName).toBe('TEXTAREA')
        expect(within(decideCard()).queryByLabelText(oldWord)).toBeNull()
      }
    )

    it('names the finding choice once: by its legend, with no aria-label on the radio group (ruling)', () => {
      renderIn('en')

      const radioGroup = within(decideCard()).getByRole('radiogroup')
      expect(radioGroup).not.toHaveAttribute('aria-label')
      expect(radioGroup).not.toHaveAttribute('aria-labelledby')
      // The fieldset's legend is the one name the choice has.
      const group = within(decideCard()).getByRole('group', { name: 'Finding' })
      expect(group.tagName).toBe('FIELDSET')
      expect(group).toContainElement(radioGroup)
    })

    it.each([
      ['en', 'Record the decision', 'Choose a finding to record the decision.'],
      ['el', 'Καταγραφή απόφασης', 'Επιλέξτε εύρημα για να καταγραφεί η απόφαση.'],
    ] as const)('(%s) keeps Decide unavailable until a finding is chosen, saying why', (language, button, reason) => {
      renderIn(language)

      const decideButton = within(decideCard()).getByRole('button', { name: button })
      expect(decideButton).toBeDisabled()
      const why = within(decideCard()).getByText(reason)
      // The reason is tied to the button, so a screen reader hears it with the button.
      expect(decideButton).toHaveAttribute('aria-describedby', why.id)
      expect(why.id).not.toBe('')
    })

    it.each([
      ['en', 'Upheld', 'Note', 'Record the decision', 'An upheld complaint needs a note saying why.'],
      ['el', 'Βάσιμη', 'Σημείωμα', 'Καταγραφή απόφασης', 'Μια βάσιμη καταγγελία χρειάζεται σημείωμα με την αιτία.'],
    ] as const)(
      '(%s) keeps Decide unavailable while Upheld has an empty or blank note, saying why; a note makes it available',
      (language, upheld, noteWord, button, reason) => {
        renderIn(language)

        fireEvent.click(within(decideCard()).getByRole('radio', { name: upheld }))
        const decideButton = within(decideCard()).getByRole('button', { name: button })
        expect(decideButton).toBeDisabled()
        expect(within(decideCard()).getByText(reason)).toBeInTheDocument()

        // Spaces alone are no note.
        const note = within(decideCard()).getByLabelText(noteWord)
        fireEvent.change(note, { target: { value: '   \n  ' } })
        expect(decideButton).toBeDisabled()
        expect(within(decideCard()).getByText(reason)).toBeInTheDocument()

        fireEvent.change(note, { target: { value: 'Seen on the restaurant camera.' } })
        expect(decideButton).toBeEnabled()
        expect(within(decideCard()).queryByText(reason)).toBeNull()
        expect(decideButton).not.toHaveAttribute('aria-describedby')
      }
    )

    it.each([
      ['No fault', 'NO_FAULT', ''],
      ['Unclear', 'UNCLEAR', '   '],
    ] as const)(
      'records %s with an empty note at once, and leaves the note out of the request (AC-5)',
      async (word, code, typed) => {
        renderIn('en')

        fireEvent.click(within(decideCard()).getByRole('radio', { name: word }))
        if (typed) fireEvent.change(within(decideCard()).getByLabelText('Note'), { target: { value: typed } })
        const decideButton = within(decideCard()).getByRole('button', { name: 'Record the decision' })
        expect(decideButton).toBeEnabled()
        expect(within(decideCard()).queryByText('Choose a finding to record the decision.')).toBeNull()
        expect(within(decideCard()).queryByText('An upheld complaint needs a note saying why.')).toBeNull()

        fireEvent.click(decideButton)
        fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Record the decision' }))

        await waitFor(() => expect(mockDecide).toHaveBeenCalledTimes(1))
        const sent = mockDecide.mock.calls[0][0]
        expect(sent.id).toBe('cmp-201')
        expect(sent.finding).toBe(code)
        // No note: nothing (not an empty string) goes in its place, so the SDK leaves it out of the body.
        expect(sent.outcome).toBeUndefined()
      }
    )

    it.each([
      [
        'en' as const,
        'RIDER' as const,
        'The finding and the note are shown to the rider who filed the complaint. Once saved they cannot be changed.',
      ],
      [
        'en' as const,
        'RESTAURANT' as const,
        'The finding and the note are shown to the rider and to whoever filed the complaint. Once saved they cannot be changed.',
      ],
      [
        'el' as const,
        'RIDER' as const,
        'Το εύρημα και το σημείωμα τα βλέπει ο διανομέας που υπέβαλε το παράπονο. Μετά την αποθήκευση δεν αλλάζουν.',
      ],
      [
        'el' as const,
        'RESTAURANT' as const,
        'Το εύρημα και το σημείωμα τα βλέπουν ο διανομέας και όποιος υπέβαλε το παράπονο. Μετά την αποθήκευση δεν αλλάζουν.',
      ],
    ])('(%s, filed by %s) the hint under Finding names the finding and the note (ruling)', (language, filedBy, hint) => {
      showComplaint({
        ...openComplaint,
        filedBy,
        filerCourierId: filedBy === 'RIDER' ? 'c-10' : null,
        about: filedBy === 'RIDER' ? 'RESTAURANT' : 'RIDER',
      })
      renderIn(language)

      const group = within(decideCard()).getByRole('group', { name: language === 'en' ? 'Finding' : 'Εύρημα' })
      expect(within(group).getByText(hint)).toBeInTheDocument()
    })

    it('(el) the confirm dialog names the chosen finding in Greek before its sentence', () => {
      renderIn('el')

      fireEvent.click(within(decideCard()).getByRole('radio', { name: 'Χωρίς υπαιτιότητα' }))
      fireEvent.click(within(decideCard()).getByRole('button', { name: 'Καταγραφή απόφασης' }))

      const dialog = screen.getByRole('alertdialog')
      expect(
        within(dialog).getByText(
          'Χωρίς υπαιτιότητα. Θα τη δουν ο διανομέας και όποιος το υπέβαλε, και δεν μπορεί να αλλάξει.'
        )
      ).toBeInTheDocument()
    })

    describe('a decided complaint', () => {
      const decided: ComplaintAdminDto = {
        ...openComplaint,
        status: 'DECIDED',
        decidedAt: '2026-11-20T15:00:00Z',
        decidedBy: 'Admin Maria',
      }

      it.each([
        ['en', 'Upheld'],
        ['el', 'Βάσιμη'],
      ] as const)('(%s) shows the finding word, then the note under it', (language, word) => {
        showComplaint({ ...decided, finding: 'UPHELD', outcome: 'Seen on the restaurant camera.' })
        renderIn(language)

        const findingLine = within(decideCard()).getByTestId('complaint-finding')
        expect(findingLine).toHaveTextContent(new RegExp(`^${word}$`))
        const noteLine = within(decideCard()).getByText('Seen on the restaurant camera.')
        // The note comes after the finding.
        expect(findingLine.compareDocumentPosition(noteLine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        // A finding is final: no Decide form on a decided complaint.
        expect(within(decideCard()).queryAllByRole('radio')).toHaveLength(0)
        expect(within(decideCard()).queryByRole('textbox')).toBeNull()
      })

      it.each([
        ['en' as const, 'NO_FAULT' as const, 'No fault'],
        ['el' as const, 'NO_FAULT' as const, 'Χωρίς υπαιτιότητα'],
        ['en' as const, 'UNCLEAR' as const, 'Unclear'],
        ['el' as const, 'UNCLEAR' as const, 'Αδιευκρίνιστη'],
      ])('(%s) a %s finding with no note shows the word and no empty paragraph', (language, finding, word) => {
        showComplaint({ ...decided, finding, outcome: null })
        renderIn(language)

        expect(within(decideCard()).getByTestId('complaint-finding')).toHaveTextContent(new RegExp(`^${word}$`))
        const paragraphs = Array.from(decideCard().querySelectorAll('p'))
        for (const paragraph of paragraphs) expect(paragraph.textContent?.trim()).not.toBe('')
        // The finding line and the "Decided ... by" line, nothing else.
        expect(paragraphs).toHaveLength(2)
      })

      it.each(['en', 'el'] as const)('(%s) an old decision with no finding shows its text alone', (language) => {
        showComplaint({ ...decided, finding: null, outcome: 'No fault found after a call with both.' })
        renderIn(language)

        expect(within(decideCard()).queryByTestId('complaint-finding')).toBeNull()
        expect(within(decideCard()).getByText('No fault found after a call with both.')).toBeInTheDocument()
        for (const word of ['Upheld', 'Unclear', 'Βάσιμη', 'Αδιευκρίνιστη', 'Χωρίς υπαιτιότητα']) {
          expect(within(decideCard()).queryByText(word)).toBeNull()
        }
      })
    })
  })

  // Row 326: a complaint withdrawn (or otherwise closed) before the rider answered has no reply and is no
  // longer waiting. Both English and Greek are rendered through the real language files via createI18n.
  describe('Reply card when waiting vs closed without a reply (row 326)', () => {
    const renderIn = (language: 'en' | 'el') =>
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <ComplaintDetails complaintId="cmp-201" />
        </I18nextProvider>
      )

    const showComplaint = (complaint: ComplaintAdminDto) =>
      mockUseGetComplaintQuery.mockReturnValue({ currentData: complaint, isError: false })

    const withdrawnWithoutReply: ComplaintAdminDto = {
      ...baseComplaintAboutRider,
      status: 'WITHDRAWN',
      riderReply: null,
      repliedAt: null,
      withdrawnReason: 'Filed on the wrong delivery by mistake.',
      withdrawnAt: '2026-11-20T14:00:00Z',
      withdrawnBy: 'Admin Giorgos',
    }

    const textsByLanguage = {
      en: {
        waitingForReply:
          "Waiting for the rider's reply. The rider was told in the app; nothing can be decided before the reply, and there is no deadline. You can still withdraw the complaint.",
        noReply: 'No reply.',
        withdrawPrompt: /You can still withdraw/i,
        waitingFragment: /Waiting for the rider's reply/i,
        withdrawButton: 'Withdraw…',
        replyFromApp: /From the rider, in the app/,
        textErased: '(text erased)',
        replyForRiderLabel: 'Enter the reply for the rider',
      },
      el: {
        waitingForReply:
          'Αναμένεται η απάντηση του διανομέα. Ενημερώθηκε στην εφαρμογή· τίποτα δεν αποφασίζεται πριν απαντήσει, και δεν υπάρχει προθεσμία. Μπορείτε πάντα να αποσύρετε το παράπονο.',
        noReply: 'Χωρίς απάντηση.',
        withdrawPrompt: /Μπορείτε πάντα να αποσύρετε/,
        waitingFragment: /Αναμένεται (?:η )?απάντηση του διανομέα/,
        withdrawButton: 'Απόσυρση…',
        replyFromApp: /Από τον διανομέα, στην εφαρμογή/,
        textErased: '(το κείμενο διαγράφηκε)',
        replyForRiderLabel: 'Καταχώριση απάντησης για τον διανομέα',
      },
    } as const

    it.each(['en', 'el'] as const)(
      '(%s) says it waits and offers withdrawal while status is AWAITING_REPLY',
      (language) => {
        const text = textsByLanguage[language]
        showComplaint({ ...baseComplaintAboutRider, status: 'AWAITING_REPLY', riderReply: null, repliedAt: null })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText(text.waitingForReply)).toBeInTheDocument()
        expect(within(replyCard).getByText(text.withdrawPrompt)).toBeInTheDocument()
        expect(within(replyCard).queryByText(text.noReply)).toBeNull()

        // The decision card also offers withdrawal while the complaint is still open and waiting.
        const decisionCard = screen.getByTestId('complaint-decision')
        expect(within(decisionCard).getByRole('button', { name: text.withdrawButton })).toBeInTheDocument()
      }
    )

    // Row 398: a deactivated rider was told nothing and cannot answer in the app.
    it.each([
      ['en', "Waiting for the rider's reply. Nothing can be decided before it is entered, and there is no deadline. You can still withdraw the complaint."],
      ['el', 'Αναμένεται η απάντηση του διανομέα. Τίποτα δεν αποφασίζεται πριν καταχωριστεί, και δεν υπάρχει προθεσμία. Μπορείτε πάντα να αποσύρετε το παράπονο.'],
    ] as const)(
      '(%s) awaiting a deactivated rider: says nothing of the app, with the box to enter the reply under it',
      (language, sentence) => {
        const text = textsByLanguage[language]
        showComplaint({
          ...baseComplaintAboutRider,
          status: 'AWAITING_REPLY',
          riderReply: null,
          repliedAt: null,
          aboutCourierDeactivated: true,
        })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        const waiting = within(replyCard).getByText(sentence)
        expect(within(replyCard).queryByText(text.waitingForReply)).toBeNull()
        const box = within(replyCard).getByLabelText(text.replyForRiderLabel)
        expect(waiting.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      }
    )

    it.each(['en', 'el'] as const)(
      '(%s) a WITHDRAWN complaint with no reply says the rider did not reply and nowhere says it waits or can be withdrawn',
      (language) => {
        const text = textsByLanguage[language]
        showComplaint(withdrawnWithoutReply)
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText(text.noReply)).toBeInTheDocument()
        expect(within(replyCard).queryByText(text.waitingForReply)).toBeNull()
        expect(within(replyCard).queryByText(text.withdrawPrompt)).toBeNull()

        // Nowhere on the whole page should it claim to be waiting for a reply or offer to withdraw it.
        expect(screen.queryByText(text.waitingForReply)).toBeNull()
        expect(screen.queryByText(text.waitingFragment)).toBeNull()
        expect(screen.queryByText(text.withdrawPrompt)).toBeNull()
        expect(screen.queryByRole('button', { name: text.withdrawButton })).toBeNull()
      }
    )

    it.each(['en', 'el'] as const)(
      '(%s) a WITHDRAWN complaint about a deactivated rider with no reply still says the rider did not reply and hides the phone-reply form',
      (language) => {
        const text = textsByLanguage[language]
        showComplaint({ ...withdrawnWithoutReply, aboutCourierDeactivated: true })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText(text.noReply)).toBeInTheDocument()
        expect(within(replyCard).queryByText(text.waitingFragment)).toBeNull()
        expect(within(replyCard).queryByLabelText(text.replyForRiderLabel)).toBeNull()
      }
    )

    it.each(['en', 'el'] as const)(
      '(%s) a DECIDED complaint with no reply says the rider did not reply and nowhere says it waits or offers withdrawal',
      (language) => {
        const text = textsByLanguage[language]
        showComplaint({
          ...baseComplaintAboutRider,
          status: 'DECIDED',
          riderReply: null,
          repliedAt: null,
          finding: 'NO_FAULT',
          outcome: null,
          decidedAt: '2026-11-20T15:00:00Z',
          decidedBy: 'Admin Maria',
        })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText(text.noReply)).toBeInTheDocument()
        expect(screen.queryByText(text.waitingFragment)).toBeNull()
        expect(screen.queryByText(text.withdrawPrompt)).toBeNull()
        expect(screen.queryByRole('button', { name: text.withdrawButton })).toBeNull()
      }
    )

    it.each(['en', 'el'] as const)(
      '(%s) a WITHDRAWN complaint where the rider already replied still shows that reply, not "did not reply"',
      (language) => {
        const text = textsByLanguage[language]
        showComplaint({
          ...withdrawnWithoutReply,
          riderReply: 'The bag was already wet when I picked it up.',
          repliedAt: '2026-11-20T13:15:00Z',
        })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText('The bag was already wet when I picked it up.')).toBeInTheDocument()
        expect(within(replyCard).getByText(text.replyFromApp)).toBeInTheDocument()
        expect(within(replyCard).queryByText(text.noReply)).toBeNull()
        expect(within(replyCard).queryByText(text.waitingFragment)).toBeNull()
        expect(screen.queryByRole('button', { name: text.withdrawButton })).toBeNull()
      }
    )

    it.each(['en', 'el'] as const)(
      '(%s) an erased reply (textErasedAt with repliedAt set) says the text was erased, never "did not reply"',
      (language) => {
        const text = textsByLanguage[language]
        // After retention erasure, riderReply is null while repliedAt records that a reply existed.
        showComplaint({
          ...withdrawnWithoutReply,
          riderReply: null,
          repliedAt: '2026-11-20T13:15:00Z',
          textErasedAt: '2027-01-01T00:00:00Z',
        })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText(text.textErased)).toBeInTheDocument()
        expect(within(replyCard).getByText(text.replyFromApp)).toBeInTheDocument()
        expect(within(replyCard).queryByText(text.noReply)).toBeNull()
        expect(within(replyCard).queryByText(text.waitingFragment)).toBeNull()
      }
    )

    it.each(['en', 'el'] as const)(
      '(%s) a WITHDRAWN complaint erased after never receiving a reply (repliedAt null) still says "did not reply", not "(text erased)"',
      (language) => {
        const text = textsByLanguage[language]
        // No reply was ever written, so erasure must not invent "(text erased)" in the reply card.
        showComplaint({
          ...withdrawnWithoutReply,
          riderReply: null,
          repliedAt: null,
          textErasedAt: '2027-01-01T00:00:00Z',
        })
        renderIn(language)

        const replyCard = screen.getByTestId('complaint-reply')
        expect(within(replyCard).getByText(text.noReply)).toBeInTheDocument()
        expect(within(replyCard).queryByText(text.textErased)).toBeNull()
        expect(within(replyCard).queryByText(text.waitingFragment)).toBeNull()
      }
    )
  })
})
