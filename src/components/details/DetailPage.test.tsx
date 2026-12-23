// Spec 0100 (AC-1, AC-2, AC-3, AC-9): the frame every record page shares: the way back, the head, and the load states.
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { formatDateTime, formatTime } from '@/i18n/format'
import type { LoadQuery } from '@/components/LoadNotice'
import { DetailColumns, DetailPage } from './DetailPage'

const refetch = jest.fn()

// Ten minutes ago and two days ago, from the clock of this run: "today" must not show a date, an older answer must.
const AT = Date.now()

// What an RTK Query hook hands the page; each test says only what differs from "still loading".
const query = (answer: Partial<LoadQuery> = {}): LoadQuery => ({ isFetching: false, refetch, ...answer })

type PageProps = Partial<React.ComponentProps<typeof DetailPage>>

const page = (props: PageProps = {}) => (
  <DetailPage
    list={{ label: 'Couriers', href: '/couriers' }}
    query={query()}
    title="Courier"
    failed="Could not load the courier."
    notFound="There is no such courier."
    {...props}
  />
)

beforeEach(() => jest.clearAllMocks())

describe('the head (AC-1, AC-2)', () => {
  it('has the breadcrumb, one h1 with the badge beside it, the line under it and the actions', () => {
    render(
      page({
        query: query({ currentData: {} }),
        title: 'Maria K.',
        badge: <span>Online</span>,
        line: 'Member since May 2026',
        actions: <button type="button">Message</button>,
      }),
    )

    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Couriers' })).toHaveAttribute('href', '/couriers')
    expect(within(crumbs).getByText('Maria K.')).toHaveAttribute('aria-current', 'page')

    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    // The badge is outside the h1, so the record's name stays the heading's name.
    expect(headings[0]).toHaveTextContent(/^Maria K\.$/)
    expect(headings[0]?.parentElement).toContainElement(screen.getByText('Online'))
    expect(screen.getByText('Member since May 2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Message' })).toBeInTheDocument()
  })

  it('the breadcrumb link runs the page\'s own way back', () => {
    const onClick = jest.fn()
    render(page({ list: { label: 'Couriers', href: '/couriers', onClick } }))

    fireEvent.click(screen.getByRole('link', { name: 'Couriers' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['loading', query()],
    ['failed', query({ error: { statusCode: 500 } })],
  ])('stands while the record is %s: the way back and the kind of record', (_state, state) => {
    render(page({ query: state }))

    expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Couriers' })).toHaveAttribute('href', '/couriers')
    expect(crumbs).toHaveTextContent('Couriers›Courier')
  })
})

describe('load states (AC-9)', () => {
  it('first load: grey boxes, "Loading" said once, no alert', () => {
    render(page())

    expect(screen.getAllByText('Loading…')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('a failure that is not "not found": the page\'s sentence in an alert, with Try again, and no grey boxes', () => {
    render(page({ query: query({ error: { statusCode: 500 } }) }))

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the courier.')
    expect(screen.queryByText('There is no such courier.')).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('not found, only when the server said so, and then no Try again', () => {
    render(page({ query: query({ error: { statusCode: 404 } }) }))

    expect(screen.getByRole('alert')).toHaveTextContent('There is no such courier.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()
  })

  it('a failed refresh keeps the page, with the line and its time above it', () => {
    render(
      page({
        query: query({ currentData: {}, error: { statusCode: 500 }, fulfilledTimeStamp: AT }),
        children: <p>The record</p>,
      }),
    )

    const line = screen.getByRole('status')
    expect(line).toHaveTextContent(`Could not refresh. Shown as of ${formatTime(new Date(AT), 'en')}.`)
    expect(line).not.toHaveClass('border-destructive')
    expect(screen.queryByRole('alert')).toBeNull()
    // "Above": it comes first in the document.
    expect(line.compareDocumentPosition(screen.getByText('The record'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('a failed refresh from another day says the day too', () => {
    const old = AT - 2 * 24 * 60 * 60 * 1000
    render(page({ query: query({ currentData: {}, error: { statusCode: 500 }, fulfilledTimeStamp: old }) }))

    expect(screen.getByRole('status')).toHaveTextContent(`Shown as of ${formatDateTime(new Date(old), 'en')}.`)
  })

  // A refresh that answers "no such record" after the page loaded still keeps what is on screen, with Try again.
  it('a 404 on a refresh does not turn the page into "not found"', () => {
    render(
      page({
        query: query({ currentData: {}, error: { statusCode: 404 }, fulfilledTimeStamp: AT }),
        children: <p>The record</p>,
      }),
    )

    expect(screen.getByText('The record')).toBeInTheDocument()
    expect(screen.queryByText('There is no such courier.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('urgent (SOS): the failed refresh is a red alert with the time', () => {
    render(
      page({
        urgent: true,
        failed: 'This SOS could not be loaded.',
        query: query({ currentData: {}, error: { statusCode: 500 }, fulfilledTimeStamp: AT }),
      }),
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(`This SOS could not be loaded. Shown as of ${formatTime(new Date(AT), 'en')}.`)
    expect(alert).toHaveClass('border-destructive', 'text-destructive')
  })

  it('Try again moves the keyboard\'s place to the page, where it stays when the button goes', () => {
    const failing = query({ currentData: {}, error: { statusCode: 500 }, fulfilledTimeStamp: AT })
    const { rerender } = render(page({ query: failing, children: <p>The record</p> }))
    const button = screen.getByRole('button', { name: 'Try again' })
    button.focus()

    fireEvent.click(button)
    expect(refetch).toHaveBeenCalledTimes(1)
    // The new try worked: the line and its button are gone.
    rerender(page({ query: query({ currentData: {} }), children: <p>The record</p> }))

    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toContainElement(screen.getByText('The record'))
  })

  it('a second press while the new try runs asks nothing more', () => {
    render(page({ query: query({ error: { statusCode: 500 }, isFetching: true }) }))
    const button = screen.getByRole('button', { name: 'Try again' })

    expect(button).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button)
    expect(refetch).not.toHaveBeenCalled()
  })

  it('an answered page has no grey boxes beside it', () => {
    render(page({ query: query({ currentData: {} }), children: <p>The record</p> }))

    expect(screen.getByText('The record')).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('what stands under the head whatever became of the record (spec 0103, AC-10, AC-12)', () => {
  it.each([
    ['loading', query()],
    ['failed', query({ error: { statusCode: 500 } })],
    ['not found', query({ error: { statusCode: 404 } })],
    ['answered', query({ currentData: {} })],
  ])('stands while the record is %s, between the head and the rest', (_state, state) => {
    render(page({ query: state, nav: <p>The arrows</p> }))

    const arrows = screen.getByText('The arrows')
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.compareDocumentPosition(arrows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const below = screen.queryByRole('alert') ?? screen.queryByRole('status')
    if (below) expect(arrows.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('the columns (AC-3)', () => {
  it('the main column comes before the side one, the order they are read in', () => {
    render(<DetailColumns main={<p>main</p>} side={<p>side</p>} />)

    expect(screen.getByText('main').compareDocumentPosition(screen.getByText('side'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})
