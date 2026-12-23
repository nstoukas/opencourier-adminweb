import React from 'react'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { SaveBar } from './SaveBar'
import type { Blocker, PendingChange } from './settingsDiff'

describe('SaveBar component (spec 0010, AC-3, AC-4, AC-14)', () => {
  const dummyChanges: PendingChange[] = [
    { key: 'quoteBaseFee', label: 'Base fee', from: '€2.00', to: '€2.50' },
    { key: 'maxAssignmentDistance', label: 'Furthest courier to offer', from: '20', to: '15' },
  ]

  it('renders always mounted, empty role="status" live region and no bar or buttons when there are no changes', () => {
    render(
      <SaveBar
        changes={[]}
        blockers={[]}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )
    const liveRegion = screen.getByRole('status')
    expect(liveRegion).toBeInTheDocument()
    expect(liveRegion).toHaveClass('sr-only')
    expect(liveRegion).toHaveTextContent('')
    expect(screen.queryByTestId('save-bar')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('announces blockers in the role="status" live region when changes and blockers exist', () => {
    const blockersList: Blocker[] = [
      { keys: ['quoteRatePerDistanceUnit'], text: 'Rate per km is empty' },
      { keys: ['link'], text: 'URL is not a valid URL' },
    ]
    render(
      <SaveBar
        changes={dummyChanges}
        blockers={blockersList}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )
    const liveRegion = screen.getByRole('status')
    expect(liveRegion).toBeInTheDocument()
    expect(liveRegion).toHaveTextContent('Save is off until you fix: Rate per km is empty; URL is not a valid URL')
  })

  it('renders "1 unsaved change:" for a single change', () => {
    const singleChange: PendingChange[] = [
      { key: 'quoteBaseFee', label: 'Base fee', from: '€2.00', to: '€2.50' },
    ]
    render(
      <SaveBar
        changes={singleChange}
        blockers={[]}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )
    expect(screen.getByText('1 unsaved change:')).toBeInTheDocument()
    expect(screen.getByText('Base fee')).toBeInTheDocument()
    expect(screen.getByText(/€2\.00/)).toBeInTheDocument()
    expect(screen.getByText(/€2\.50/)).toBeInTheDocument()
  })

  it('renders "N unsaved changes:" and each "Label old → new"', () => {
    render(
      <SaveBar
        changes={dummyChanges}
        blockers={[]}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )
    expect(screen.getByText('2 unsaved changes:')).toBeInTheDocument()
    expect(screen.getByText('Base fee')).toBeInTheDocument()
    expect(screen.getByText('Furthest courier to offer')).toBeInTheDocument()
  })

  it('renders region change as "Service area redrawn"', () => {
    const regionChange: PendingChange[] = [
      { key: 'region', label: 'Service area', from: '', to: '' },
    ]
    render(
      <SaveBar
        changes={regionChange}
        blockers={[]}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )
    expect(screen.getByText('Service area')).toBeInTheDocument()
    expect(screen.getByText(/redrawn/)).toBeInTheDocument()
  })

  it('disables Save button and references save-all-blockers via aria-describedby when blockers exist', () => {
    const blockersList: Blocker[] = [
      { keys: ['quoteBaseFee'], text: 'Base fee is empty' },
      { keys: ['link'], text: 'URL is not a valid URL' },
    ]
    render(
      <SaveBar
        changes={dummyChanges}
        blockers={blockersList}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )

    const saveButton = screen.getByRole('button', { name: /save changes/i })
    expect(saveButton).toBeDisabled()
    expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')

    const blockersContainer = document.getElementById('save-all-blockers')
    expect(blockersContainer).not.toBeNull()
    expect(blockersContainer?.textContent).toContain('Base fee is empty')
    expect(blockersContainer?.textContent).toContain('URL is not a valid URL')
  })

  it('enables Save button and removes aria-describedby when blockers list is empty', () => {
    render(
      <SaveBar
        changes={dummyChanges}
        blockers={[]}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )

    const saveButton = screen.getByRole('button', { name: /save changes/i })
    expect(saveButton).not.toBeDisabled()
    expect(saveButton).not.toHaveAttribute('aria-describedby')
    expect(document.getElementById('save-all-blockers')).toBeNull()
  })

  it('invokes onSave and onDiscard callbacks on button clicks', () => {
    const mockOnSave = jest.fn()
    const mockOnDiscard = jest.fn()

    render(
      <SaveBar
        changes={dummyChanges}
        blockers={[]}
        isSaving={false}
        onGoTo={jest.fn()}
        onDiscard={mockOnDiscard}
        onSave={mockOnSave}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /discard/i }))
    expect(mockOnDiscard).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
    expect(mockOnSave).toHaveBeenCalledTimes(1)
  })

  it('disables buttons and shows "Saving…" while isSaving is true', () => {
    render(
      <SaveBar
        changes={dummyChanges}
        blockers={[]}
        isSaving={true}
        onGoTo={jest.fn()}
        onDiscard={jest.fn()}
        onSave={jest.fn()}
      />
    )

    const saveButton = screen.getByRole('button', { name: /saving…/i })
    const discardButton = screen.getByRole('button', { name: /discard/i })

    expect(saveButton).toBeDisabled()
    expect(discardButton).toBeDisabled()
  })
})

describe('SaveBar links, refusal and place (spec 0102, AC-7 to AC-9)', () => {
  const changes: PendingChange[] = [
    { key: 'quoteBaseFee', label: 'Base fee', from: '€2.00', to: '€2.50' },
    { key: 'customerDetailsRetentionMonths', label: 'Customer details', from: '6', to: '2' },
    { key: 'region', label: 'Service area', from: '', to: '' },
  ]
  const blockers: Blocker[] = [
    { keys: ['restaurantHistoryDays', 'customerDetailsRetentionMonths'], text: 'History is too long' },
  ]

  const renderBar = (props: Partial<React.ComponentProps<typeof SaveBar>> = {}) => {
    const all = {
      changes,
      blockers: [] as Blocker[],
      isSaving: false,
      onGoTo: jest.fn(),
      onDiscard: jest.fn(),
      onSave: jest.fn(),
      ...props,
    }
    const view = render(<SaveBar {...all} />)
    return { ...view, ...all }
  }

  it('AC-7: each change is a link to the section of its setting and asks to go to that setting', () => {
    const { onGoTo } = renderBar()
    const expected = [
      ['Base fee', '#pricing', 'quoteBaseFee'],
      ['Customer details', '#privacy', 'customerDetailsRetentionMonths'],
      ['Service area', '#service-area', 'region'],
    ]
    for (const [name, href, key] of expected) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('href', href)
      fireEvent.click(link)
      expect(onGoTo).toHaveBeenLastCalledWith(key)
    }
    expect(onGoTo).toHaveBeenCalledTimes(3)
  })

  it.each(['ctrlKey', 'metaKey', 'shiftKey', 'altKey'])(
    'AC-7: a click with %s held opens elsewhere, so this page goes nowhere',
    (held) => {
      const { onGoTo } = renderBar({ blockers })

      for (const name of ['Base fee', 'History is too long']) {
        fireEvent.click(screen.getByRole('link', { name }), { [held]: true })
      }

      expect(onGoTo).not.toHaveBeenCalled()
    },
  )

  it('AC-7: a thing that stops Save is a link to its first key, the changed one', () => {
    const { onGoTo } = renderBar({ blockers })
    const link = screen.getByRole('link', { name: 'History is too long' })
    expect(link).toHaveAttribute('href', '#instance')
    fireEvent.click(link)
    expect(onGoTo).toHaveBeenCalledWith('restaurantHistoryDays')
  })

  it('AC-8: what stops Save stands before the changes, in one scrolling area of at most 30% of the height', () => {
    renderBar({ blockers })
    const reason = screen.getByRole('link', { name: 'History is too long' })
    const change = screen.getByRole('link', { name: 'Base fee' })
    expect(reason.compareDocumentPosition(change) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const area = reason.closest('.overflow-y-auto') as HTMLElement
    expect(area).not.toBeNull()
    expect(area).toHaveClass('max-h-[30svh]')
    expect(area).toContainElement(change)
    // The buttons stay outside the scrolling area, and are 48 px high on a phone.
    const save = screen.getByRole('button', { name: /save changes/i })
    expect(area).not.toContainElement(save)
    expect(save.parentElement).toHaveClass('max-md:[&_button]:min-h-12')
  })

  it('AC-7: the bar stands at the foot of the window, pushed down under a short section', () => {
    renderBar()
    expect(screen.getByTestId('save-bar')).toHaveClass('sticky', 'bottom-0', 'mt-auto')
  })

  it('AC-9: a refused save says why in the bar, in red, with every change still listed', () => {
    renderBar({ saveError: 'The server said no' })
    const alert = within(screen.getByTestId('save-bar')).getByRole('alert')
    expect(alert).toHaveTextContent('The server said no')
    expect(alert).toHaveClass('text-destructive')
    expect(screen.getByText('3 unsaved changes:')).toBeInTheDocument()
  })

  it('AC-9: with no refusal the bar has no alert', () => {
    renderBar({ saveError: null })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('AC-7: no bar is drawn while nothing is unsaved, whatever else is passed', () => {
    renderBar({ changes: [], saveError: 'old refusal', blockers })
    expect(screen.queryByTestId('save-bar')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('AC-8: its height is told to the page so nothing is covered, and taken back when the bar goes', () => {
    const real = window.ResizeObserver
    const callbacks: (() => void)[] = []
    const disconnect = jest.fn()
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        callbacks.push(callback)
      }
      observe() {}
      unobserve() {}
      disconnect = disconnect
    } as unknown as typeof ResizeObserver
    const rect = jest
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ height: 123 } as DOMRect)
    try {
      const { rerender, onGoTo, onDiscard, onSave } = renderBar()
      act(() => callbacks.forEach((callback) => callback()))
      const { style } = document.documentElement
      expect(style.getPropertyValue('--save-bar-height')).toBe('123px')
      expect(style.scrollPaddingBottom).toBe('123px')
      rerender(
        <SaveBar changes={[]} blockers={[]} isSaving={false} onGoTo={onGoTo} onDiscard={onDiscard} onSave={onSave} />,
      )
      expect(disconnect).toHaveBeenCalled()
      expect(style.getPropertyValue('--save-bar-height')).toBe('')
      expect(style.scrollPaddingBottom).toBe('')
    } finally {
      window.ResizeObserver = real
      rect.mockRestore()
    }
  })
})
