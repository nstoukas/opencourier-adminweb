import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { ChargesOverviewPage } from './ChargesOverviewPage'
import { useGetPartnerChargeMonthQuery } from '@/api/partnerChargeApi'
import { FIRST_MONTH } from '@/utils/athensMonth'
import { en } from '@/i18n/resources/en'
import type { PartnerChargeMonthDto } from '@/backend-admin-sdk'

const DELIVERY_FEE_NOTE = en.charges.deliveryFeeNote

const mockDownloadCsv = jest.fn()
jest.mock('./chargesCsv', () => ({
  ...jest.requireActual('./chargesCsv'),
  downloadCsv: (...args: any[]) => mockDownloadCsv(...args),
}))

jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      const query = href.query || {}
      for (const [key, value] of Object.entries(query)) {
        if (path.includes(`[${key}]`)) {
          path = path.replace(`[${key}]`, String(value))
        }
      }
      const searchParams = new URLSearchParams()
      for (const [key, value] of Object.entries(query)) {
        if (!href.pathname?.includes(`[${key}]`)) {
          searchParams.set(key, String(value))
        }
      }
      const qs = searchParams.toString()
      resolvedHref = qs ? `${path}?${qs}` : path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

let mockRouter = {
  pathname: '/charges',
  query: {} as Record<string, string | undefined>,
  isReady: true,
  push: jest.fn(),
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

jest.mock('../../api/partnerChargeApi', () => ({
  useGetPartnerChargeMonthQuery: jest.fn(),
}))

const mockUseGetPartnerChargeMonthQuery = useGetPartnerChargeMonthQuery as jest.Mock

describe('ChargesOverviewPage (spec 0036, AC-1, AC-2, AC-4, AC-10)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRouter = {
      pathname: '/charges',
      query: { month: '2026-11' },
      isReady: true,
      push: jest.fn(),
    }
  })

  it('shows empty state "No charges in November 2026" for a month with no charges', () => {
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: '2026-11',
        restaurants: [],
        charges: [],
        earlierUnbilled: [],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<ChargesOverviewPage />)

    expect(screen.getByText('No charges in November 2026')).toBeInTheDocument()
    const downloadButton = screen.getByRole('button', { name: /Download CSV/i })
    expect(downloadButton).toBeDisabled()
  })

  it('renders restaurants in server order with name, count, charged, billed, unbilled', () => {
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: '2026-11',
        restaurants: [
          {
            partnerId: 'p-1',
            partnerName: 'Nosh',
            count: 3,
            totals: [{ currencyCode: 'EUR', charged: 3500, billed: 1500, unbilled: 2000 }],
          },
          {
            partnerId: 'p-2',
            partnerName: 'Souvlaki Bar',
            count: 1,
            totals: [{ currencyCode: 'EUR', charged: 1000, billed: 1000, unbilled: 0 }],
          },
        ],
        charges: [
          {
            id: 'c-1',
            partnerId: 'p-1',
            partnerName: 'Nosh',
            createdAt: '2026-11-10T10:00:00Z',
            happenedAt: '2026-11-10T10:00:00Z',
            reason: 'WAITING',
            waitMinutes: 10,
            removalLabel: null,
            amount: 2000,
            currencyCode: 'EUR',
            deliveryId: 'del-123456789012',
            orderReference: 'ORD-1',
            billId: null,
            bill: null,
          },
        ],
        earlierUnbilled: [],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<ChargesOverviewPage />)

    // Restaurant links
    const noshLink = screen.getByRole('link', { name: 'Nosh' })
    expect(noshLink).toHaveAttribute('href', '/charges/2026-11/p-1')

    const souvlakiLink = screen.getByRole('link', { name: 'Souvlaki Bar' })
    expect(souvlakiLink).toHaveAttribute('href', '/charges/2026-11/p-2')

    // Table values for Nosh
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('€35.00')).toBeInTheDocument()
    expect(screen.getByText('€15.00')).toBeInTheDocument()
    expect(screen.getByText('€20.00')).toBeInTheDocument()

    // Fixed note under table
    expect(screen.getByText(DELIVERY_FEE_NOTE)).toBeInTheDocument()

    // Download CSV button is enabled
    const downloadButton = screen.getByRole('button', { name: /Download CSV/i })
    expect(downloadButton).toBeEnabled()
    fireEvent.click(downloadButton)
    expect(mockDownloadCsv).toHaveBeenCalledWith('charges-2026-11.csv', expect.any(String))
  })

  it('renders earlier unbilled months line with links to each month', () => {
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: '2026-11',
        restaurants: [],
        charges: [],
        earlierUnbilled: [
          { month: '2026-09', count: 2 },
          { month: '2026-10', count: 1 },
        ],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<ChargesOverviewPage />)

    // 3 unbilled charges in earlier months: September 2026, October 2026
    expect(screen.getByText(/3 unbilled charges in earlier months:/i)).toBeInTheDocument()

    const sepLink = screen.getByRole('link', { name: 'September 2026' })
    expect(sepLink).toHaveAttribute('href', '/charges?month=2026-09')

    const octLink = screen.getByRole('link', { name: 'October 2026' })
    expect(octLink).toHaveAttribute('href', '/charges?month=2026-10')
  })

  it('Previous and Next buttons push ?month= to router', () => {
    // The arrows stop at this month in Athens (spec 0103, AC-10), so the clock is fixed.
    jest.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') })
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: '2026-11',
        restaurants: [],
        charges: [],
        earlierUnbilled: [],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<ChargesOverviewPage />)

    const prevButton = screen.getByRole('button', { name: /Previous/i })
    fireEvent.click(prevButton)
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/charges',
      query: { month: '2026-10' },
    })

    const nextButton = screen.getByRole('button', { name: /Next/i })
    fireEvent.click(nextButton)
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/charges',
      query: { month: '2026-12' },
    })
    jest.useRealTimers()
  })

  it('Previous is disabled at ?month=1970-01 and enabled at 1970-02; while router.isReady is false the month query is skipped', () => {
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: FIRST_MONTH,
        restaurants: [],
        charges: [],
        earlierUnbilled: [],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    mockRouter.query = { month: FIRST_MONTH }
    mockRouter.isReady = true
    const { rerender } = render(<ChargesOverviewPage />)

    const prevButton = screen.getByRole('button', { name: /Previous/i })
    // Spec 0103, AC-10: it leads nowhere and says so, without dropping the keyboard's place.
    expect(prevButton).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(prevButton)
    expect(mockRouter.push).not.toHaveBeenCalled()

    mockRouter.query = { month: '1970-02' }
    rerender(<ChargesOverviewPage />)
    expect(screen.getByRole('button', { name: /Previous/i })).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(screen.getByRole('button', { name: /Previous/i }))
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/charges', query: { month: '1970-01' } })

    mockRouter.isReady = false
    mockRouter.query = {}
    rerender(<ChargesOverviewPage />)
    expect(mockUseGetPartnerChargeMonthQuery).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ skip: true })
    )
  })

  it('with a fixture in two currencies (EUR and USD): totals show both figures joined with " · ", never one summed figure', () => {
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: '2026-11',
        restaurants: [
          {
            partnerId: 'p-multi',
            partnerName: 'Global Bistro',
            count: 2,
            totals: [
              { currencyCode: 'EUR', charged: 3500, billed: 1500, unbilled: 2000 },
              { currencyCode: 'USD', charged: 5000, billed: 2000, unbilled: 3000 },
            ],
          },
        ],
        charges: [],
        earlierUnbilled: [],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<ChargesOverviewPage />)

    expect(screen.getByText('€35.00 · US$50.00')).toBeInTheDocument()
    expect(screen.getByText('€15.00 · US$20.00')).toBeInTheDocument()
    expect(screen.getByText('€20.00 · US$30.00')).toBeInTheDocument()

    // Never a single summed figure across currencies (e.g. 85, 35+50, etc.)
    expect(screen.queryByText(/85/)).toBeNull()
  })

  it('scans visible text on ChargesOverviewPage for "fee" and "delivery price", allowing only DELIVERY_FEE_NOTE', () => {
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      currentData: {
        month: '2026-11',
        restaurants: [
          {
            partnerId: 'p-1',
            partnerName: 'Nosh',
            count: 1,
            totals: [{ currencyCode: 'EUR', charged: 1000, billed: 0, unbilled: 1000 }],
          },
        ],
        charges: [
          {
            id: 'c-1',
            partnerId: 'p-1',
            partnerName: 'Nosh',
            createdAt: '2026-11-10T10:00:00Z',
            happenedAt: '2026-11-10T10:00:00Z',
            reason: 'WAITING',
            waitMinutes: 10,
            removalLabel: null,
            amount: 1000,
            currencyCode: 'EUR',
            deliveryId: 'del-123456789012',
            orderReference: 'ORD-1',
            billId: null,
            bill: null,
          },
        ],
        earlierUnbilled: [],
      } as PartnerChargeMonthDto,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    const { container } = render(<ChargesOverviewPage />)
    const textContent = container.textContent || ''

    // Remove the allowed DELIVERY_FEE_NOTE
    const sanitized = textContent.replace(DELIVERY_FEE_NOTE, '')

    expect(sanitized).not.toMatch(/\bfee\b/i)
    expect(sanitized).not.toMatch(/delivery price/i)
  })
})

describe('ChargesOverviewPage (spec 0103, AC-5, AC-10, AC-11, AC-18)', () => {
  const restaurant = {
    partnerId: 'p-1',
    partnerName: 'Nosh',
    count: 1,
    totals: [{ currencyCode: 'EUR', charged: 1000, billed: 0, unbilled: 1000 }],
  }

  const answer = (over: Partial<PartnerChargeMonthDto> = {}, query: Record<string, unknown> = {}) => {
    const data = { month: '2026-11', restaurants: [], charges: [], earlierUnbilled: [], ...over }
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      data,
      currentData: data,
      error: undefined,
      isFetching: false,
      refetch: jest.fn(),
      ...query,
    })
  }

  const renderGreek = () =>
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ChargesOverviewPage />
      </I18nextProvider>
    )

  beforeEach(() => {
    jest.clearAllMocks()
    mockRouter = { pathname: '/charges', query: { month: '2026-11' }, isReady: true, push: jest.fn() }
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  const next = () => screen.getByRole('button', { name: 'Next' })
  const previous = () => screen.getByRole('button', { name: 'Previous' })

  it('stands the month as the page h2 between the two arrows', () => {
    answer()
    render(<ChargesOverviewPage />)

    const heading = screen.getByRole('heading', { level: 2, name: 'November 2026' })
    expect(previous().compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(heading.compareDocumentPosition(next()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('writes the month in Greek for a Greek reader', () => {
    answer()
    renderGreek()

    expect(screen.getByRole('heading', { level: 2, name: 'Νοέμβριος 2026' })).toBeInTheDocument()
  })

  it('leads no further than the present month', () => {
    jest.useFakeTimers({ now: new Date('2026-11-15T10:00:00Z') })
    answer()
    render(<ChargesOverviewPage />)

    expect(next()).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(next())
    expect(mockRouter.push).not.toHaveBeenCalled()
    expect(previous()).toHaveAttribute('aria-disabled', 'false')
  })

  it('takes the present month from Athens, not from UTC', () => {
    // 22:30 UTC on 30 November is already 1 December in Athens.
    jest.useFakeTimers({ now: new Date('2026-11-30T22:30:00Z') })
    answer()
    render(<ChargesOverviewPage />)

    expect(next()).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(next())
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/charges', query: { month: '2026-12' } })
  })

  it('opens an address with a later month and leads back from it, but no further on', () => {
    jest.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') })
    mockRouter.query = { month: '2027-05' }
    answer({ month: '2027-05' })
    render(<ChargesOverviewPage />)

    expect(screen.getByRole('heading', { level: 2, name: 'May 2027' })).toBeInTheDocument()
    fireEvent.click(next())
    expect(mockRouter.push).not.toHaveBeenCalled()
    fireEvent.click(previous())
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/charges', query: { month: '2027-04' } })
  })

  it('says earlier unbilled charges in a blue note, not as an alert, in Greek too', () => {
    answer({ earlierUnbilled: [{ month: '2026-09', count: 2 }] })
    renderGreek()

    const note = screen.getByRole('note')
    expect(note).toHaveTextContent('2 χρεώσεις προς τιμολόγηση σε προηγούμενους μήνες:')
    expect(note).toHaveClass('bg-info-soft')
    expect(screen.getByRole('link', { name: 'Σεπτέμβριος 2026' })).toHaveAttribute('href', '/charges?month=2026-09')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('has no note when nothing earlier is unbilled', () => {
    answer()
    render(<ChargesOverviewPage />)

    expect(screen.queryByRole('note')).toBeNull()
  })

  it('keeps the note on delivery fees under the sentence that stands for the lines', () => {
    answer()
    render(<ChargesOverviewPage />)

    const empty = screen.getByText('No charges in November 2026')
    const feeNote = screen.getByText(DELIVERY_FEE_NOTE)
    expect(empty.compareDocumentPosition(feeNote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers Try again when the first load fails, and never says there are no charges', () => {
    const refetch = jest.fn()
    mockUseGetPartnerChargeMonthQuery.mockReturnValue({
      data: undefined,
      currentData: undefined,
      error: { statusCode: 500 },
      isFetching: false,
      refetch,
    })
    render(<ChargesOverviewPage />)

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the charges.')
    expect(screen.queryByText('No charges in November 2026')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
    // Try again never drops the keyboard's place (AC-25).
    expect(document.activeElement).not.toBe(document.body)
  })

  it('keeps the rows after a failed refresh, with Try again', () => {
    answer({ restaurants: [restaurant] }, { error: { statusCode: 500 } })
    render(<ChargesOverviewPage />)

    expect(screen.getByRole('link', { name: 'Nosh' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Could not refresh.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  describe('waived charges on the overview (spec 0110, AC-12, AC-14)', () => {
    const waivedLine = {
      id: 'c-waived',
      partnerId: 'p-waived-only',
      partnerName: 'Only Waived Grill',
      createdAt: '2026-11-10T10:00:00Z',
      happenedAt: '2026-11-10T10:00:00Z',
      reason: 'CANCELLATION' as const,
      waitMinutes: null,
      removalLabel: null,
      amount: 600,
      currencyCode: 'EUR',
      deliveryId: 'del-waived-111111',
      orderReference: 'ORD-W',
      billId: null,
      bill: null,
      waivedAt: '2026-11-11T10:00:00Z',
      waivedByLabel: 'Maria P.',
      waiveReason: 'Mistake',
    }
    const countingLine = {
      ...waivedLine,
      id: 'c-count',
      partnerId: 'p-1',
      partnerName: 'Nosh',
      amount: 1000,
      deliveryId: 'del-count-222222',
      orderReference: 'ORD-C',
      waivedAt: null,
      waivedByLabel: null,
      waiveReason: null,
    }

    it('hides waived columns when no restaurant has waived charges', () => {
      answer({ restaurants: [restaurant], charges: [countingLine] })
      render(<ChargesOverviewPage />)

      expect(screen.queryByRole('columnheader', { name: 'Waived' })).toBeNull()
      expect(screen.queryByRole('columnheader', { name: 'Waived charges' })).toBeNull()
    })

    it('shows waived count and total columns when any restaurant has waived charges, and still lists a restaurant with only waived charges', () => {
      answer({
        restaurants: [
          { ...restaurant, waivedCount: 0, totals: [{ currencyCode: 'EUR', charged: 1000, billed: 0, unbilled: 1000, waived: 0 }] },
          {
            partnerId: 'p-waived-only',
            partnerName: 'Only Waived Grill',
            count: 0,
            waivedCount: 2,
            totals: [{ currencyCode: 'EUR', charged: 0, billed: 0, unbilled: 0, waived: 600 }],
          },
        ],
        charges: [countingLine, waivedLine],
      })
      render(<ChargesOverviewPage />)

      expect(screen.getByRole('columnheader', { name: 'Waived charges' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Waived' })).toBeInTheDocument()
      const onlyWaivedLink = screen.getByRole('link', { name: 'Only Waived Grill' })
      expect(onlyWaivedLink).toHaveAttribute('href', '/charges/2026-11/p-waived-only')
      const onlyWaivedRow = onlyWaivedLink.closest('tr') as HTMLElement
      expect(onlyWaivedRow).toHaveTextContent('€6.00')

      // CSV includes counting line and leaves waived line out.
      const csvButton = screen.getByRole('button', { name: /Download CSV/i })
      expect(csvButton).toBeEnabled()
      fireEvent.click(csvButton)
      const csvContent = mockDownloadCsv.mock.calls[0]?.[1] as string
      expect(csvContent).toContain('del-count-222222')
      expect(csvContent).not.toContain('del-waived-111111')
    })

    it('disables Download CSV when the month has only waived charges, while still listing the restaurant', () => {
      answer({
        restaurants: [
          {
            partnerId: 'p-waived-only',
            partnerName: 'Only Waived Grill',
            count: 0,
            waivedCount: 1,
            totals: [{ currencyCode: 'EUR', charged: 0, billed: 0, unbilled: 0, waived: 600 }],
          },
        ],
        charges: [waivedLine],
      })
      render(<ChargesOverviewPage />)

      expect(screen.getByRole('link', { name: 'Only Waived Grill' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Download CSV/i })).toBeDisabled()
    })
  })
})
