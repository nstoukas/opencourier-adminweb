// Spec 0100 (AC-9, AC-21): one complaint in the new design.
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ComplaintAdminDto } from '@/backend-admin-sdk'
import { athensDayTime } from '@/utils/athensMonth'
import { ComplaintDetails } from './ComplaintDetails'

// The page links by route pattern and query, as the pages router does; the stand in fills the pattern in.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: React.ComponentProps<'a'> & { href: unknown }) => {
    const target = href as string | { pathname: string; query: Record<string, string> }
    const path =
      typeof target === 'string'
        ? target
        : Object.entries(target.query).reduce((out, [key, value]) => out.replace(`[${key}]`, value), target.pathname)
    return (
      <a href={path} {...rest}>
        {children}
      </a>
    )
  },
}))
jest.mock('./ComplaintPhoto', () => ({ ComplaintPhoto: () => <div data-testid="photo" /> }))
const mockComplaint = jest.fn()
jest.mock('../../api/complaintApi', () => {
  const mutation = () => [jest.fn(), { isLoading: false }]
  return {
    useGetComplaintQuery: () => mockComplaint(),
    useDecideComplaintMutation: mutation,
    useWithdrawComplaintMutation: mutation,
    useReplyForRiderMutation: mutation,
  }
})

const complaint = (over: Partial<ComplaintAdminDto> = {}): ComplaintAdminDto => ({
  id: 'cmp-1',
  delivery: { id: 'del-1', pickupName: 'Taverna Ouzeri', createdAt: '2026-11-20T12:00:00Z' },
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
  hasPhoto: true,
  status: 'OPEN',
  createdAt: '2026-11-20T12:30:00Z',
  riderReply: 'The lid was loose.',
  repliedAt: '2026-11-20T13:00:00Z',
  replyEnteredBy: null,
  replyEnteredForRider: false,
  finding: null,
  outcome: null,
  decidedAt: null,
  decidedBy: null,
  withdrawnReason: null,
  withdrawnAt: null,
  withdrawnBy: null,
  ...over,
})

function show(answer: Record<string, unknown>) {
  mockComplaint.mockReturnValue({ isFetching: false, refetch: jest.fn(), ...answer })
  return render(<ComplaintDetails complaintId="cmp-1" />)
}

const head = () => screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement

describe('a complaint (AC-21)', () => {
  it.each([
    ['OPEN', 'Open'],
    ['DECIDED', 'Decided'],
    ['WITHDRAWN', 'Withdrawn'],
  ] as const)('%s: the badge beside the title says the state, and the line says when it was made', (status, words) => {
    show({ currentData: complaint({ status }) })

    expect(within(head()).getByText(new RegExp(words, 'i'))).toBeInTheDocument()
    expect(within(head()).getByRole('heading', { level: 1 })).toHaveTextContent(/^Complaint: Food damaged$/)
    expect(head()).toHaveTextContent(athensDayTime('2026-11-20T12:30:00Z'))
  })

  it('stands complaint with its photo, reply, decision in the main column, then the details with the links', () => {
    show({ currentData: complaint() })

    const cards = screen.getAllByRole('heading', { level: 2 }).map((h) => h.closest('.rounded-xl') as HTMLElement)
    expect(cards).toHaveLength(4)
    const [text, reply, decision, details] = cards as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]
    expect(text).toBe(screen.getByTestId('complaint-text'))
    expect(within(text).getByTestId('photo')).toBeInTheDocument()
    expect(reply).toBe(screen.getByTestId('complaint-reply'))
    expect(reply).toHaveTextContent('The lid was loose.')
    expect(decision).toBe(screen.getByTestId('complaint-decision'))
    expect(within(details).getByRole('link', { name: /Taverna Ouzeri/ })).toHaveAttribute('href', '/deliveries/del-1')
    expect(within(details).getByRole('link', { name: /Panos Moped/ })).toHaveAttribute('href', '/couriers/c-33')
  })

  it('has the findings under each other, none chosen, and Decide off until one is', () => {
    show({ currentData: complaint() })

    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    radios.forEach((radio) => expect(radio).not.toBeChecked())
    expect(screen.getByRole('radiogroup')).toHaveClass('flex-col')
    expect(screen.getByRole('button', { name: /decision/i })).toBeDisabled()
  })

  it('a server failure has Try again; a missing complaint does not', () => {
    const { unmount } = show({ error: { statusCode: 500 } })
    expect(screen.getByRole('alert')).toHaveTextContent('The complaint could not be loaded.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    unmount()

    show({ error: { statusCode: 404 } })
    expect(screen.getByRole('alert')).toHaveTextContent('There is no such complaint.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('a failed refresh keeps the complaint, and the note already typed', () => {
    const { rerender } = show({ currentData: complaint() })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Half a sentence' } })

    mockComplaint.mockReturnValue({
      currentData: complaint(),
      error: { statusCode: 500 },
      fulfilledTimeStamp: Date.now(),
      isFetching: false,
      refetch: jest.fn(),
    })
    rerender(<ComplaintDetails complaintId="cmp-1" />)

    expect(screen.getByRole('textbox')).toHaveValue('Half a sentence')
    expect(screen.getByText(/Could not refresh\. Shown as of \d{2}:\d{2}\./)).toBeInTheDocument()
    expect(screen.getByTestId('complaint-text')).toBeInTheDocument()
  })
})
