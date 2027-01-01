// Spec 0120 (AC-11): GoToPageLater loads "Go to page" after the page, remembers an early press
// until the file arrives, forgets it if the user moves on or 8 s pass, and retries a lost file only on a new press.
import React, { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { DynamicOptionsLoadingProps } from 'next/dynamic'
import type { GoToPageProps } from './GoToPage'

interface DynamicController {
  status: 'loading' | 'loaded' | 'error'
  error: Error | null
  fetchCount: number
  options: { ssr?: boolean; loading?: React.ComponentType<DynamicOptionsLoadingProps> } | null
  reset: () => void
  deliver: () => void
  lose: (error?: Error) => void
}

// Replace next/dynamic with a controllable stub so each test can hold back, fail, or deliver GoToPage.
// The controller lives inside the mock factory because Jest hoists both jest.mock and ES imports.
jest.mock('next/dynamic', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ReactLib = require('react') as typeof import('react')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { act: actLib } = require('@testing-library/react') as typeof import('@testing-library/react')

  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((rerender) => rerender())

  const controller: DynamicController = {
    status: 'loading',
    error: null,
    fetchCount: 0,
    options: null,
    reset() {
      this.status = 'loading'
      this.error = null
      this.fetchCount = 0
      listeners.clear()
    },
    // Pretend the dynamic JS file just arrived from the network.
    deliver() {
      actLib(() => {
        this.status = 'loaded'
        this.error = null
        notify()
      })
    },
    // Pretend the dynamic JS file failed to download.
    lose(error = new Error('ChunkLoadError')) {
      actLib(() => {
        this.status = 'error'
        this.error = error
        notify()
      })
    },
  }

  function pretendDynamic(
    _loader: () => Promise<unknown>,
    options?: { ssr?: boolean; loading?: React.ComponentType<DynamicOptionsLoadingProps> },
  ) {
    controller.options = options ?? null
    const Loading = options?.loading

    return function PretendDynamicGoToPage(props: GoToPageProps) {
      const [, forceUpdate] = ReactLib.useReducer((n: number) => n + 1, 0)

      ReactLib.useEffect(() => {
        listeners.add(forceUpdate)
        // First mount starts fetching the chunk once in the background.
        if (controller.fetchCount === 0 && controller.status === 'loading') {
          controller.fetchCount = 1
        }
        return () => {
          listeners.delete(forceUpdate)
        }
      }, [])

      const retry = ReactLib.useCallback(() => {
        controller.fetchCount += 1
        controller.status = 'loading'
        controller.error = null
        notify()
      }, [])

      if (controller.status === 'loaded') {
        if (!props.open) return null
        return (
          <div data-go-to-page="" role="dialog" aria-label="Go to page">
            <input aria-label="Search pages" />
            <button type="button">Dispatch</button>
          </div>
        )
      }

      if (!Loading) return null
      return (
        <Loading
          isLoading={controller.status === 'loading'}
          error={controller.error}
          pastDelay={false}
          timedOut={false}
          retry={retry}
        />
      )
    }
  }

  return { __esModule: true, default: pretendDynamic, __controller: controller }
})

import { GoToPageLater } from './GoToPageLater'
import { useGoToPageKeys } from './goToPageKeys'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mockDynamic = (require('next/dynamic') as { __controller: DynamicController }).__controller

// Mirrors how DefaultLayout wires GoToPageLater alongside the Ctrl K / ⌘K key listener and open button.
function Harness({ onOpenChangeSpy }: { onOpenChangeSpy?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const handleOpenChange = (next: boolean) => {
    onOpenChangeSpy?.(next)
    setOpen(next)
  }
  useGoToPageKeys(() => handleOpenChange(true))

  return (
    <div>
      <button type="button" onClick={() => handleOpenChange(true)}>
        Go to page
      </button>
      <button type="button">Elsewhere</button>
      <p>Page still works</p>
      <GoToPageLater open={open} onOpenChange={handleOpenChange} />
    </div>
  )
}

const openPalette = () => document.querySelector<HTMLElement>('[data-go-to-page]')

// A real browser fires pointerdown before click; GoToPageLater listens on pointerdown.
const clickElement = (el: HTMLElement) => {
  fireEvent.pointerDown(el)
  fireEvent.click(el)
}

const pressCtrlK = (key: 'k' | 'κ' = 'k') => fireEvent.keyDown(document.body, { key, ctrlKey: true })

beforeEach(() => {
  mockDynamic.reset()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('GoToPageLater (spec 0120, AC-11)', () => {
  it('configures next/dynamic with ssr: false so the list is browser-only', () => {
    expect(mockDynamic.options?.ssr).toBe(false)
  })

  it('stays closed when the file arrives without a press, and opens on a later press', () => {
    render(<Harness />)
    expect(mockDynamic.fetchCount).toBe(1)
    expect(openPalette()).toBeNull()

    mockDynamic.deliver()
    expect(openPalette()).toBeNull()

    pressCtrlK()
    expect(openPalette()).not.toBeNull()
  })

  it.each([
    ['the Go to page button', () => clickElement(screen.getByRole('button', { name: 'Go to page' }))],
    ['Ctrl K', () => pressCtrlK('k')],
    ['Ctrl κ (Greek keyboard)', () => pressCtrlK('κ')],
  ])('pressed via %s before the file came: nothing opens yet, and the list opens when it comes', (_, trigger) => {
    render(<Harness />)

    trigger()
    expect(openPalette()).toBeNull()

    mockDynamic.deliver()
    expect(openPalette()).not.toBeNull()
  })

  it('pressed, then a click anywhere, then the file comes: does NOT open; the next press opens it', () => {
    render(<Harness />)

    pressCtrlK()
    expect(openPalette()).toBeNull()

    // Clicking anywhere else while waiting means the user moved on.
    clickElement(screen.getByRole('button', { name: 'Elsewhere' }))

    mockDynamic.deliver()
    expect(openPalette()).toBeNull()

    pressCtrlK()
    expect(openPalette()).not.toBeNull()
  })

  it('pressed, then another key, then the file comes: does NOT open; the next press opens it', () => {
    render(<Harness />)

    clickElement(screen.getByRole('button', { name: 'Go to page' }))
    expect(openPalette()).toBeNull()

    // Typing another key while waiting cancels the pending open.
    fireEvent.keyDown(document.body, { key: 'a' })

    mockDynamic.deliver()
    expect(openPalette()).toBeNull()

    clickElement(screen.getByRole('button', { name: 'Go to page' }))
    expect(openPalette()).not.toBeNull()
  })

  it.each([
    ['Ctrl K', 'k' as const],
    ['Ctrl κ', 'κ' as const],
  ])('%s pressed twice while waiting still opens the list when the file comes', (_, key) => {
    render(<Harness />)

    pressCtrlK(key)
    pressCtrlK(key)
    expect(openPalette()).toBeNull()

    mockDynamic.deliver()
    expect(openPalette()).not.toBeNull()
  })

  it('pressed, 8 seconds pass, then the file comes: does NOT open; the next press opens it', () => {
    jest.useFakeTimers()
    render(<Harness />)

    pressCtrlK()
    act(() => {
      jest.advanceTimersByTime(8_000)
    })

    mockDynamic.deliver()
    expect(openPalette()).toBeNull()

    pressCtrlK()
    expect(openPalette()).not.toBeNull()
  })

  it('pressed, 7 seconds pass, then the file comes: still opens', () => {
    jest.useFakeTimers()
    render(<Harness />)

    pressCtrlK()
    act(() => {
      jest.advanceTimersByTime(7_000)
    })

    mockDynamic.deliver()
    expect(openPalette()).not.toBeNull()
  })

  it('lost in the background, never pressed: fetched once, not retried again and again, and the page still works', () => {
    jest.useFakeTimers()
    const { rerender } = render(<Harness />)
    expect(mockDynamic.fetchCount).toBe(1)

    mockDynamic.lose()
    act(() => {
      jest.advanceTimersByTime(15_000)
    })
    rerender(<Harness />)

    expect(mockDynamic.fetchCount).toBe(1)
    expect(openPalette()).toBeNull()
    expect(screen.getByText('Page still works')).toBeInTheDocument()
  })

  it('lost in the background, then pressed: fetched once more and opens when it comes', () => {
    render(<Harness />)
    expect(mockDynamic.fetchCount).toBe(1)

    mockDynamic.lose()
    expect(mockDynamic.fetchCount).toBe(1)

    pressCtrlK()
    expect(mockDynamic.fetchCount).toBe(2)
    expect(openPalette()).toBeNull()

    mockDynamic.deliver()
    expect(openPalette()).not.toBeNull()
  })

  it('lost while a press waits: forgets the press without auto-retrying, and the next press fetches again', () => {
    const onOpenChangeSpy = jest.fn()
    render(<Harness onOpenChangeSpy={onOpenChangeSpy} />)
    expect(mockDynamic.fetchCount).toBe(1)

    pressCtrlK()
    expect(onOpenChangeSpy).toHaveBeenLastCalledWith(true)

    // File fails while the user is waiting: the pending open must be forgotten and not auto-retried.
    mockDynamic.lose()
    expect(mockDynamic.fetchCount).toBe(1)
    expect(onOpenChangeSpy).toHaveBeenLastCalledWith(false)

    // A second press starts a new fetch; if that also fails, it is forgotten again without looping.
    pressCtrlK()
    expect(mockDynamic.fetchCount).toBe(2)
    mockDynamic.lose()
    expect(mockDynamic.fetchCount).toBe(2)
    expect(onOpenChangeSpy).toHaveBeenLastCalledWith(false)

    // A third press fetches once more and opens as soon as the file arrives.
    pressCtrlK()
    expect(mockDynamic.fetchCount).toBe(3)
    mockDynamic.deliver()
    expect(openPalette()).not.toBeNull()
  })

  it('taken off the page while waiting: leaves no timer and no click or key listener behind', () => {
    jest.useFakeTimers()
    const onOpenChange = jest.fn()

    const { unmount } = render(<GoToPageLater open={true} onOpenChange={onOpenChange} />)
    expect(jest.getTimerCount()).toBe(1)

    unmount()
    expect(jest.getTimerCount()).toBe(0)

    act(() => {
      jest.advanceTimersByTime(10_000)
    })
    fireEvent.pointerDown(document.body)
    fireEvent.keyDown(document.body, { key: 'a' })

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('once the list is open, a key or click inside it (or time passing) does not close it through GoToPageLater', () => {
    jest.useFakeTimers()
    const onOpenChangeSpy = jest.fn()
    render(<Harness onOpenChangeSpy={onOpenChangeSpy} />)

    pressCtrlK()
    mockDynamic.deliver()
    expect(openPalette()).not.toBeNull()
    onOpenChangeSpy.mockClear()

    // Interact inside the loaded list and advance past the 8 s wait window.
    const input = screen.getByRole('textbox', { name: 'Search pages' })
    clickElement(input)
    fireEvent.keyDown(input, { key: 'c' })
    clickElement(screen.getByRole('button', { name: 'Dispatch' }))
    act(() => {
      jest.advanceTimersByTime(10_000)
    })

    expect(onOpenChangeSpy).not.toHaveBeenCalledWith(false)
    expect(openPalette()).not.toBeNull()
  })
})
