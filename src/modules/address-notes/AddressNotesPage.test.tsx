import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AddressNotesPage from '../../pages/address-notes'
import type { AddressNoteAdminDto } from '../../backend-admin-sdk'

// Mock DefaultLayout to isolate the page without requiring full layout & nav providers
const mockAnswerGetFlaggedAddressNotesQuery = jest.fn()
const mockAnswerSearchAddressNotesQuery = jest.fn()
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

// Mock AddressNoteRow to test page-level rendering and interactions independently
jest.mock('./AddressNoteRow', () => ({
  AddressNoteRow: ({ note }: { note: AddressNoteAdminDto }) => (
    <div data-testid={`note-row-${note.id}`}>{note.note}</div>
  ),
}))

jest.mock('../../api/addressNoteApi', () => ({
  useGetFlaggedAddressNotesQuery: (...args: unknown[]) => require('../../test-utils/listQuery').listQuery(mockAnswerGetFlaggedAddressNotesQuery(...args)),
  useSearchAddressNotesQuery: (...args: unknown[]) => require('../../test-utils/listQuery').listQuery(mockAnswerSearchAddressNotesQuery(...args)),
}))


describe('AddressNotesPage (spec 0053, AC-7, row 82 review, decision 82.12)', () => {
  const sampleFlaggedNote: AddressNoteAdminDto = {
    id: 'flagged-1',
    note: 'Gate requires code 5678',
    latitude: 39.364,
    longitude: 22.948,
    address: 'Iasonos 40',
    actor: 'COURIER',
    authorCourierId: 'c-1',
    authorName: 'Kostas',
    upvotes: 3,
    flags: [{ id: 'f-1', reason: 'Code expired', createdAt: '2026-11-20T10:00:00Z' }],
    createdAt: '2026-11-10T10:00:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
    lastConfirmedAt: '2026-11-18T10:00:00Z',
  }

  const sampleSearchNote: AddressNoteAdminDto = {
    id: 'search-1',
    note: 'Deliver to second floor',
    latitude: 39.361,
    longitude: 22.942,
    address: 'Dimitriados 20',
    actor: 'COURIER',
    authorCourierId: 'c-2',
    authorName: 'Maria',
    upvotes: 1,
    flags: [],
    createdAt: '2026-11-12T10:00:00Z',
    updatedAt: '2026-11-12T10:00:00Z',
    lastConfirmedAt: '2026-11-19T10:00:00Z',
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockAnswerGetFlaggedAddressNotesQuery.mockReturnValue({
      currentData: [],
      isLoading: false,
      isError: false,
    })
    mockAnswerSearchAddressNotesQuery.mockReturnValue({
      currentData: undefined,
      isLoading: false,
      isError: false,
    })
  })

  describe('Header and Page layout (AC-7)', () => {
    it('renders page header title and description', () => {
      render(<AddressNotesPage />)

      expect(screen.getByRole('heading', { level: 1, name: 'Address notes' })).toBeInTheDocument()
      expect(
        screen.getByText(
          'What riders wrote about places. Notes describe the place, never the person; delete any that break the rules.'
        )
      ).toBeInTheDocument()
    })
  })

  describe('Flagged notes section (AC-7, row 82 review)', () => {
    it('renders "Flagged by riders" heading and lists flagged notes', () => {
      mockAnswerGetFlaggedAddressNotesQuery.mockReturnValue({
        currentData: [sampleFlaggedNote],
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      expect(screen.getByRole('heading', { level: 2, name: 'Flagged by riders' })).toBeInTheDocument()
      expect(screen.getByTestId('note-row-flagged-1')).toBeInTheDocument()
      expect(screen.getByText('Gate requires code 5678')).toBeInTheDocument()
    })

    it('shows Skeleton loading state while flagged notes are loading (currentData is undefined)', () => {
      mockAnswerGetFlaggedAddressNotesQuery.mockReturnValue({
        currentData: undefined,
        isLoading: true,
        isError: false,
      })

      render(<AddressNotesPage />)

      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByText('No flagged notes.')).toBeNull()
    })

    it('displays "No flagged notes." when flagged list is empty', () => {
      mockAnswerGetFlaggedAddressNotesQuery.mockReturnValue({
        currentData: [],
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      expect(screen.getByText('No flagged notes.')).toBeInTheDocument()
      expect(screen.queryByText('Loading…')).toBeNull()
    })

    it('displays error message when flagged query fails', () => {
      mockAnswerGetFlaggedAddressNotesQuery.mockReturnValue({
        currentData: undefined,
        isLoading: false,
        isError: true,
      })

      render(<AddressNotesPage />)

      expect(screen.getByText('Could not load the flagged notes.')).toBeInTheDocument()
    })
  })

  describe('Search notes section (AC-7, cross check 9, row 82 review, decision 82.12)', () => {
    it('renders search input, button, and prompt message without querying before a street is typed', () => {
      render(<AddressNotesPage />)

      expect(screen.getByRole('heading', { level: 2, name: 'Find a note by street' })).toBeInTheDocument()
      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      expect(input).toBeInTheDocument()
      expect(input).toHaveAttribute('maxLength', '100')
      expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument()

      // Prompt message when search is empty (ruling: no default list of every note in town)
      expect(
        screen.getByText('Type a street, an address or coordinates to see the notes there.')
      ).toBeInTheDocument()
      expect(screen.queryByText('No notes yet.')).toBeNull()
      expect(screen.queryByText('Nothing matches')).toBeNull()

      // RTK Query is skipped when search === ''
      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenCalledWith(
        { search: '', page: 1, perPage: 20 },
        { skip: true }
      )
    })

    it('submits search query and triggers query with trimmed search and skip: false', () => {
      render(<AddressNotesPage />)

      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenCalledWith(
        { search: '', page: 1, perPage: 20 },
        { skip: true }
      )

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: '  Iasonos  ' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenLastCalledWith(
        { search: 'Iasonos', page: 1, perPage: 20 },
        { skip: false }
      )
    })

    it('shows Skeleton loading state while search is in flight (searchData is undefined)', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: undefined,
        isLoading: false,
        isFetching: true,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      // Loading skeleton is shown while data is undefined; "Nothing matches" does not flash
      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByText('Nothing matches')).toBeNull()
    })

    it('renders search results when data lands', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 1, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Dimitriados' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(screen.getByTestId('note-row-search-1')).toBeInTheDocument()
      expect(screen.getByText('Deliver to second floor')).toBeInTheDocument()
      expect(screen.queryByText('Nothing matches')).toBeNull()
    })

    it('says "Nothing matches" only when search is active and returned data has empty list', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [], total: 0, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Nonexistent street' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    })

    it('displays error message when search query fails', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: undefined,
        isLoading: false,
        isError: true,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(screen.getByText('Could not load the notes.')).toBeInTheDocument()
    })
  })

  describe('Pagination (AC-7, row 82 review, decision 82.12)', () => {
    it('does not render pagination when search is empty even if total > perPage', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 45, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      expect(screen.queryByRole('button', { name: 'Go to previous page' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Go to next page' })).toBeNull()
      expect(screen.queryByText(/Page 1 of/)).toBeNull()
    })

    it('does not render pagination when search is active and total <= perPage (pageCount <= 1)', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 15, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(screen.queryByRole('button', { name: 'Go to previous page' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Go to next page' })).toBeNull()
      expect(screen.queryByText(/Page 1 of/)).toBeNull()
    })

    it('renders pagination controls when search is active and total > perPage (pageCount > 1)', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 45, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const prevBtn = screen.getByRole('button', { name: 'Go to previous page' })
      const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
      expect(prevBtn).toBeInTheDocument()
      expect(prevBtn).toHaveAttribute('aria-disabled', 'true') // On page 1, Previous does nothing
      expect(nextBtn).toBeInTheDocument()
      expect(nextBtn).toHaveAttribute('aria-disabled', 'false')
      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    })

    it('clicking Next increments page and triggers search query with next page', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 45, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))

      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenLastCalledWith(
        { search: 'Iasonos', page: 2, perPage: 20 },
        { skip: false }
      )
    })

    it('submitting a new search resets page back to 1', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 45, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      // Advance to page 2
      fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenLastCalledWith(
        { search: 'Iasonos', page: 2, perPage: 20 },
        { skip: false }
      )

      // Run new search
      fireEvent.change(input, { target: { value: 'New Street' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenLastCalledWith(
        { search: 'New Street', page: 1, perPage: 20 },
        { skip: false }
      )
    })

    it('clamps page back to new last page when total shrinks below current page (row 82 review, decision 82.12)', async () => {
      // User is on page 3 of 3 (total 45, PER_PAGE 20)
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 45, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      const { rerender } = render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      // Advance to page 2
      fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
      // Advance to page 3
      fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))

      expect(mockAnswerSearchAddressNotesQuery).toHaveBeenLastCalledWith(
        { search: 'Iasonos', page: 3, perPage: 20 },
        { skip: false }
      )

      // Now a note deletion on page 3 reduces total from 45 to 35 (pageCount drops to 2)
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 35, page: 3, perPage: 20 },
        isLoading: false,
        isError: false,
      })
      rerender(<AddressNotesPage />)

      // Clamping effect detects page (3) > count (2), sets page to 2
      await waitFor(() => {
        expect(mockAnswerSearchAddressNotesQuery).toHaveBeenLastCalledWith(
          { search: 'Iasonos', page: 2, perPage: 20 },
          { skip: false }
        )
      })
    })

    it('keeps previous pageCount while next page is loading so pager stays mounted', () => {
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: { data: [sampleSearchNote], total: 45, page: 1, perPage: 20 },
        isLoading: false,
        isError: false,
      })

      const { rerender } = render(<AddressNotesPage />)

      const input = screen.getByRole('textbox', { name: 'Street, address or coordinates' })
      fireEvent.change(input, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()

      // Transition to loading page 2 (currentData is undefined while fetching)
      mockAnswerSearchAddressNotesQuery.mockReturnValue({
        currentData: undefined,
        isLoading: false,
        isFetching: true,
        isError: false,
      })
      rerender(<AddressNotesPage />)

      // Pager stays mounted with last known page count (Page 1 of 3)
      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Go to next page' })).toBeInTheDocument()
    })
  })
})
