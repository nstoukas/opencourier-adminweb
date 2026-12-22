import React from 'react'
import { render, screen } from '@testing-library/react'
import { Skeleton } from './Skeleton'

// Row 308: loading skeleton uses bg-secondary so it stands out cleanly from the white page
// (neither bg-primary/10 from the old look nor bg-muted).
describe('Skeleton design foundation (row 308)', () => {
  it('renders with bg-secondary (never bg-primary/10 or bg-muted), animate-pulse, and rounded-md', () => {
    render(<Skeleton data-testid="loading-skeleton" />)
    const skeleton = screen.getByTestId('loading-skeleton')

    expect(skeleton).toHaveClass('animate-pulse', 'rounded-md', 'bg-secondary')
    expect(skeleton).not.toHaveClass('bg-primary/10')
    expect(skeleton).not.toHaveClass('bg-muted')
  })

  it('merges caller size classes while keeping bg-secondary and forwards HTML attributes', () => {
    render(<Skeleton data-testid="row-skeleton" aria-hidden="true" className="h-4 w-32" />)
    const skeleton = screen.getByTestId('row-skeleton')

    expect(skeleton).toHaveAttribute('aria-hidden', 'true')
    expect(skeleton).toHaveClass('animate-pulse', 'rounded-md', 'bg-secondary', 'h-4', 'w-32')
  })
})
