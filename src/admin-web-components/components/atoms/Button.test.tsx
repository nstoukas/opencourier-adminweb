import React from 'react'
import { render, screen } from '@testing-library/react'
import { Button } from './Button'

// Row 308 / spec 0082 (and decision 307.2 follow-up): default, sm, and lg buttons use smallest
// heights (min-h-9, min-h-8, min-h-10) with no fixed h-<n> so two-line Greek labels can grow,
// icon buttons stay fixed squares, xl is 48px and offer is 100px, outline edge uses border-strong
// (never input), and one shared ink focus ring applies across every variant, destructive included.
describe('Button design foundation (row 308, spec 0082)', () => {
  const FOCUS_RING_CLASSES = [
    'focus-visible:border-ring',
    'focus-visible:outline-none',
    'focus-visible:ring-[3px]',
    'focus-visible:ring-ring/50',
  ]

  // Finds any fixed Tailwind height class like h-8, h-9, h-10, or h-[36px] (ignores min-h-*).
  const fixedHeightClassesOf = (el: HTMLElement) =>
    el.className.split(/\s+/).filter((cls) => /^h-(?:\d+|\[.+\])$/.test(cls))

  it('uses border-border-strong (never border-input) for the outline variant', () => {
    render(<Button variant="outline">Cancel</Button>)
    const button = screen.getByRole('button', { name: 'Cancel' })

    expect(button).toHaveClass('border', 'border-border-strong', 'bg-background', 'text-foreground', 'shadow-sm')
    expect(button).not.toHaveClass('border-input')
  })

  it('keeps the exact same focus ring on a destructive (red) button as on every other button', () => {
    const variants = ['default', 'destructive', 'outline', 'secondary', 'ghost', 'success', 'warning'] as const
    render(
      <div>
        {variants.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
      </div>
    )

    const destructiveButton = screen.getByRole('button', { name: 'destructive' })
    expect(destructiveButton).toHaveClass('bg-destructive', 'text-destructive-foreground')
    expect(destructiveButton).toHaveClass(...FOCUS_RING_CLASSES)

    // No destructive-tinted focus ring or focus border overrides the shared ink ring.
    const destructiveClasses = destructiveButton.className.split(/\s+/)
    expect(destructiveClasses.filter((cls) => cls.startsWith('focus-visible:') && cls.includes('destructive'))).toEqual([])

    const focusClassesOf = (el: HTMLElement) =>
      el.className
        .split(/\s+/)
        .filter((cls) => cls.startsWith('focus-visible:'))
        .sort()

    for (const variant of variants) {
      const btn = screen.getByRole('button', { name: variant })
      expect(btn).toHaveClass(...FOCUS_RING_CLASSES)
      expect(focusClassesOf(btn)).toEqual(focusClassesOf(destructiveButton))
    }
  })

  it('uses smallest heights (min-h-9, min-h-8, min-h-10) and no fixed h-<n> on default, sm, and lg buttons', () => {
    render(
      <div>
        <Button>Ολοκλήρωση παραγγελίας για τον διανομέα</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="xl">Extra large</Button>
        <Button size="offer">Accept</Button>
      </div>
    )

    const defaultBtn = screen.getByRole('button', { name: 'Ολοκλήρωση παραγγελίας για τον διανομέα' })
    const smallBtn = screen.getByRole('button', { name: 'Small' })
    const largeBtn = screen.getByRole('button', { name: 'Large' })

    expect(defaultBtn).toHaveClass('min-h-9', 'px-4', 'py-1.5')
    expect(defaultBtn).not.toHaveClass('min-h-10')
    expect(fixedHeightClassesOf(defaultBtn)).toEqual([])

    expect(smallBtn).toHaveClass('min-h-8', 'px-3', 'py-1')
    expect(fixedHeightClassesOf(smallBtn)).toEqual([])

    expect(largeBtn).toHaveClass('min-h-10', 'px-6', 'py-2')
    expect(fixedHeightClassesOf(largeBtn)).toEqual([])

    // Touch sizes keep their fixed heights (48px xl, 100px offer).
    expect(screen.getByRole('button', { name: 'Extra large' })).toHaveClass('h-12', 'text-base', 'font-semibold')
    expect(screen.getByRole('button', { name: 'Accept' })).toHaveClass('h-offer', 'rounded-xl', 'text-base', 'font-semibold')
  })

  it('lets a caller set a fixed height like h-12 on default, sm, and lg buttons', () => {
    render(
      <div>
        <Button className="h-12">Default 48px</Button>
        <Button size="sm" className="h-12">
          Small 48px
        </Button>
        <Button size="lg" className="h-12">
          Large 48px
        </Button>
      </div>
    )

    const defaultTall = screen.getByRole('button', { name: 'Default 48px' })
    const smallTall = screen.getByRole('button', { name: 'Small 48px' })
    const largeTall = screen.getByRole('button', { name: 'Large 48px' })

    expect(defaultTall).toHaveClass('h-12', 'px-4')
    expect(fixedHeightClassesOf(defaultTall)).toEqual(['h-12'])

    expect(smallTall).toHaveClass('h-12', 'px-3')
    expect(fixedHeightClassesOf(smallTall)).toEqual(['h-12'])

    expect(largeTall).toHaveClass('h-12', 'px-6')
    expect(fixedHeightClassesOf(largeTall)).toEqual(['h-12'])
  })

  it('keeps icon buttons as fixed squares (h-9 w-9 for icon, size-12 for icon-xl)', () => {
    render(
      <div>
        <Button size="icon" aria-label="Icon" />
        <Button size="icon-xl" aria-label="Icon XL" />
      </div>
    )

    const iconBtn = screen.getByRole('button', { name: 'Icon' })
    const iconXlBtn = screen.getByRole('button', { name: 'Icon XL' })

    expect(iconBtn).toHaveClass('h-9', 'w-9')
    expect(iconBtn).not.toHaveClass('min-h-9')

    expect(iconXlBtn).toHaveClass('size-12')
    expect(iconXlBtn).not.toHaveClass('min-h-9')
    expect(iconXlBtn).not.toHaveClass('min-h-12')
  })

  it('keeps transparent 1px border on filled buttons and ink text on warning buttons', () => {
    render(
      <div>
        <Button>Save</Button>
        <Button variant="warning">Confirm last call</Button>
        <Button disabled>Disabled</Button>
      </div>
    )

    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('border', 'border-transparent', 'active:scale-[.98]')
    expect(screen.getByRole('button', { name: 'Confirm last call' })).toHaveClass(
      'bg-warning',
      'text-warning-foreground'
    )
    expect(screen.getByRole('button', { name: 'Disabled' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Disabled' })).toHaveClass('disabled:opacity-50', 'disabled:pointer-events-none')
  })
})
