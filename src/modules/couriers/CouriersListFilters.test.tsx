import React, { useEffect, useRef } from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import type { CourierApiGetManyCouriersRequest } from '@/backend-admin-sdk'
import {
  CouriersListFilters,
  COURIER_LIST_STATUSES,
  type CourierListStatus,
} from './CouriersListFilters'
import { createI18n } from '@/i18n/createI18n'
import { SEARCH_DELAY_MS, useListSearch } from '@/components/lists/useListPage'

const t = createI18n('en').t

// Spec 0099: the row only shows the text now; the wait, the trimming and what counts as a new search are the
// shared hook's. This stands where the page stands, so the same promises are still asked of the two together.
type HarnessProps = Omit<React.ComponentProps<typeof CouriersListFilters>, 'text' | 'onTextChange'> & {
  onSearchChange: (search: string | undefined) => void
}

function Filters({ onSearchChange, ...props }: HarnessProps) {
  const { text, setText, search } = useListSearch()
  const sent = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (search === sent.current) return
    sent.current = search
    onSearchChange(search)
  }, [search])
  return <CouriersListFilters {...props} text={text} onTextChange={setText} />
}

describe('CouriersListFilters (row 97: filter and search controls)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.runOnlyPendingTimers()
    jest.useRealTimers()
  })

  it('renders a button group named "Show couriers" with the four status options (spec 0051 adds Deactivated)', () => {
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={jest.fn()}
      />
    )

    // The group container must have role="group" and aria-label="Show couriers"
    const group = screen.getByRole('group', { name: 'Show couriers' })
    expect(group).toBeInTheDocument()

    // Exactly four buttons: All, Working now, Offline, Deactivated (spec 0051, AC-6)
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(4)
    expect(buttons[0]).toHaveTextContent('All')
    expect(buttons[1]).toHaveTextContent('Working now')
    expect(buttons[2]).toHaveTextContent('Offline')
    expect(buttons[3]).toHaveTextContent('Deactivated')
    // All stays the tab the list opens on: deactivated riders are listed there too, with a label.
    expect(COURIER_LIST_STATUSES.map((option) => option.value)).toEqual(['all', 'working', 'offline', 'deactivated'])
  })

  it.each(COURIER_LIST_STATUSES)(
    'sets aria-pressed="true" on exactly one button ($labelKey) when status is "$value"',
    ({ value, labelKey }) => {
      render(
        <Filters
          status={value}
          onStatusChange={jest.fn()}
          onSearchChange={jest.fn()}
        />
      )

      // Exactly one button across the group must have aria-pressed="true"
      const pressedButtons = screen.getAllByRole('button', { pressed: true })
      expect(pressedButtons).toHaveLength(1)
      expect(pressedButtons[0]).toHaveTextContent(t(labelKey))

      // The other three buttons must have aria-pressed="false"
      const unpressedButtons = screen.getAllByRole('button', { pressed: false })
      expect(unpressedButtons).toHaveLength(3)

      for (const option of COURIER_LIST_STATUSES) {
        const btn = screen.getByRole('button', { name: t(option.labelKey) })
        expect(btn).toHaveAttribute('aria-pressed', option.value === value ? 'true' : 'false')
      }
    }
  )

  it.each([
    { label: 'All', expected: 'all' as CourierListStatus },
    { label: 'Working now', expected: 'working' as CourierListStatus },
    { label: 'Offline', expected: 'offline' as CourierListStatus },
    { label: 'Deactivated', expected: 'deactivated' as CourierListStatus },
  ])('clicking "$label" calls onStatusChange with "$expected"', ({ label, expected }) => {
    const onStatusChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={onStatusChange}
        onSearchChange={jest.fn()}
      />
    )

    const button = screen.getByRole('button', { name: label })
    fireEvent.click(button)

    expect(onStatusChange).toHaveBeenCalledTimes(1)
    expect(onStatusChange).toHaveBeenCalledWith(expected)
  })

  it('renders a search box labelled "Search couriers" with type="search" and maxLength 100', () => {
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={jest.fn()}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })
    expect(searchInput).toBeInTheDocument()
    expect(searchInput).toHaveAttribute('maxLength', '100')
    expect(searchInput).toHaveAttribute('type', 'search')
    expect(searchInput).toHaveAttribute('placeholder', 'Name or phone')
  })

  it('calls onSearchChange once, 300 ms after the last key (not before), with trimmed text', () => {
    const onSearchChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })

    // Type text with leading and trailing spaces
    fireEvent.change(searchInput, { target: { value: '   Nikos Pappas   ' } })

    // Immediately after typing: not called
    expect(onSearchChange).not.toHaveBeenCalled()

    // 299 ms later: still not called
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS - 1)
    })
    expect(onSearchChange).not.toHaveBeenCalled()

    // At 300 ms: called exactly once with the trimmed text
    act(() => {
      jest.advanceTimersByTime(1)
    })
    expect(onSearchChange).toHaveBeenCalledTimes(1)
    expect(onSearchChange).toHaveBeenCalledWith('Nikos Pappas')
  })

  it('debounces rapid keystrokes so typing a name sends only one request 300 ms after the last key', () => {
    const onSearchChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })

    // Simulate typing letter by letter with 100 ms pauses
    fireEvent.change(searchInput, { target: { value: 'N' } })
    act(() => {
      jest.advanceTimersByTime(100)
    })
    fireEvent.change(searchInput, { target: { value: 'Ni' } })
    act(() => {
      jest.advanceTimersByTime(100)
    })
    fireEvent.change(searchInput, { target: { value: 'Nik' } })
    act(() => {
      jest.advanceTimersByTime(100)
    })
    fireEvent.change(searchInput, { target: { value: 'Niko' } })
    act(() => {
      jest.advanceTimersByTime(100)
    })
    fireEvent.change(searchInput, { target: { value: 'Nikos' } })

    // Still not called before the 300 ms delay from the LAST key
    expect(onSearchChange).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(299)
    })
    expect(onSearchChange).not.toHaveBeenCalled()

    // At 300 ms after the final keystroke: called exactly once with "Nikos"
    act(() => {
      jest.advanceTimersByTime(1)
    })
    expect(onSearchChange).toHaveBeenCalledTimes(1)
    expect(onSearchChange).toHaveBeenCalledWith('Nikos')
  })

  it('calls onSearchChange with undefined when the search box contains only spaces or is blank', () => {
    const onSearchChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })

    // Spaces only typed into an empty box sends nothing (trimmed search unchanged from undefined)
    fireEvent.change(searchInput, { target: { value: '     ' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })
    expect(onSearchChange).not.toHaveBeenCalled()

    // Typing "nikos", waiting, then clearing to spaces only calls onSearchChange(undefined) once
    fireEvent.change(searchInput, { target: { value: 'nikos' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })
    expect(onSearchChange).toHaveBeenCalledTimes(1)
    expect(onSearchChange).toHaveBeenCalledWith('nikos')

    // Clearing to spaces only triggers onSearchChange(undefined)
    fireEvent.change(searchInput, { target: { value: '   ' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })
    expect(onSearchChange).toHaveBeenCalledTimes(2)
    expect(onSearchChange).toHaveBeenLastCalledWith(undefined)
  })

  it('does not call onSearchChange on the first render (mount)', () => {
    const onSearchChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    // Advancing past the debounce delay does not fire onSearchChange on mount
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS * 2)
    })
    expect(onSearchChange).not.toHaveBeenCalled()
  })

  it('does not call onSearchChange when settled text trims to the same search as last sent ("nikos" then "nikos ")', () => {
    const onSearchChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })

    // First search: "nikos"
    fireEvent.change(searchInput, { target: { value: 'nikos' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })
    expect(onSearchChange).toHaveBeenCalledTimes(1)
    expect(onSearchChange).toHaveBeenCalledWith('nikos')

    // Append space: "nikos " trims to "nikos", which matches last sent
    fireEvent.change(searchInput, { target: { value: 'nikos ' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })
    // No second call because the trimmed search did not change
    expect(onSearchChange).toHaveBeenCalledTimes(1)
  })

  it('calls onSearchChange with undefined when the search box is emptied', () => {
    const onSearchChange = jest.fn()
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })

    // First, search for a courier
    fireEvent.change(searchInput, { target: { value: 'Pappas' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })
    expect(onSearchChange).toHaveBeenCalledWith('Pappas')

    // Then empty the search box
    fireEvent.change(searchInput, { target: { value: '' } })
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS)
    })

    // Last call must be undefined
    expect(onSearchChange).toHaveBeenLastCalledWith(undefined)
  })

  it('cancels pending search timer on unmount', () => {
    const onSearchChange = jest.fn()
    const { unmount } = render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={onSearchChange}
      />
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })
    fireEvent.change(searchInput, { target: { value: 'Eleni' } })

    unmount()

    // The hook takes its timer away with it.
    expect(jest.getTimerCount()).toBe(0)

    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS + 100)
    })

    // Not called after unmount
    expect(onSearchChange).not.toHaveBeenCalled()
  })

  it('derives CourierListStatus from CourierApiGetManyCouriersRequest["status"] (compile-time check)', () => {
    const all: CourierListStatus = 'all'
    const working: CourierListStatus = 'working'
    const offline: CourierListStatus = 'offline'

    const sdkAll: CourierApiGetManyCouriersRequest['status'] = all
    const sdkWorking: CourierApiGetManyCouriersRequest['status'] = working
    const sdkOffline: CourierApiGetManyCouriersRequest['status'] = offline

    expect([sdkAll, sdkWorking, sdkOffline]).toEqual([
      'all',
      'working',
      'offline',
    ])
  })

  it('uses flex-wrap on the filter row so controls wrap as whole controls at 820 px (row 264)', () => {
    const { container } = render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={jest.fn()}
      />
    )

    const row = container.firstElementChild as HTMLElement
    expect(row).toHaveClass('flex', 'flex-wrap')
  })

  it('uses border-border-strong (never border-input) on the filter toggle group and border-input on the search field (row 308)', () => {
    render(
      <Filters
        status="all"
        onStatusChange={jest.fn()}
        onSearchChange={jest.fn()}
      />
    )

    const group = screen.getByRole('group', { name: 'Show couriers' })
    expect(group).toHaveClass('border', 'border-border-strong')
    expect(group).not.toHaveClass('border-input')

    for (const btn of screen.getAllByRole('button')) {
      expect(btn).toHaveClass('focus-visible:border-ring', 'focus-visible:ring-[3px]', 'focus-visible:ring-ring/50')
    }

    const searchInput = screen.getByRole('searchbox', { name: 'Search couriers' })
    expect(searchInput).toHaveClass('border-input')
    expect(searchInput).not.toHaveClass('border-border-strong')
  })
})
