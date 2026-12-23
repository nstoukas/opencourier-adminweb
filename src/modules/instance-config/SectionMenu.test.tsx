import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { SectionMenu } from './SectionMenu'

const NAMES = [
  'Pricing',
  'Matching',
  'Box',
  'Fairness',
  'Offers',
  'Two orders',
  'Rider pay',
  'Removal reasons',
  'Restaurant delays',
  'Shifts',
  'Time worked',
  'Review requests',
  'Service area',
  'Instance',
  'Privacy',
  'Public pages',
  'Change history',
]

const menu = () => screen.getByRole('navigation', { name: 'Settings sections' })
const link = (id: string) => document.getElementById(`menu-${id}`) as HTMLElement

describe('SectionMenu (spec 0102, AC-1 to AC-3 and AC-6)', () => {
  it('AC-1: lists the 17 sections in order with their names, each a plain link to its address', () => {
    render(<SectionMenu open={null} marks={{}} />)
    const links = within(menu()).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(NAMES)
    expect(links[0]).toHaveAttribute('href', '#pricing')
    expect(links[5]).toHaveAttribute('href', '#two-orders')
    expect(links[16]).toHaveAttribute('href', '#change-history')
    for (const a of links) expect(a.getAttribute('href')).toMatch(/^#[a-z-]+$/)
  })

  it('AC-2: marks the open section by its ground and aria-current, and no other', () => {
    render(<SectionMenu open="box" marks={{}} />)
    expect(link('box')).toHaveAttribute('aria-current', 'true')
    expect(link('box')).toHaveClass('bg-accent', 'font-semibold')
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(1)
    expect(link('pricing')).not.toHaveClass('lg:bg-accent')
    expect(link('pricing')).not.toHaveClass('bg-accent')
  })

  it('AC-2: with no name Pricing is marked by its ground only, on a wide window only', () => {
    render(<SectionMenu open={null} marks={{}} />)
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(0)
    expect(link('pricing')).toHaveClass('lg:bg-accent')
    expect(link('pricing')).not.toHaveClass('bg-accent')
    expect(link('matching')).not.toHaveClass('lg:bg-accent')
  })

  it('AC-2: stays in sight, never taller than the window less the SOS strip, the page\'s title and the save bar', () => {
    render(<SectionMenu open={null} marks={{}} />)
    expect(menu()).toHaveClass('lg:sticky', 'lg:overflow-y-auto')
    expect(menu().className).toContain(
      'lg:max-h-[calc(100svh_-_var(--alerts-height,0px)_-_var(--save-bar-height,0px)_-_6rem)]',
    )
  })

  it('AC-3: below 1024 px the menu shows alone with no name, and steps aside with one', () => {
    const { unmount } = render(<SectionMenu open={null} marks={{}} />)
    expect(menu()).not.toHaveClass('max-lg:hidden')
    unmount()
    render(<SectionMenu open="box" marks={{}} />)
    expect(menu()).toHaveClass('max-lg:hidden')
  })

  it('AC-3: on a phone each row is at least 48 px high and has an arrow', () => {
    render(<SectionMenu open={null} marks={{}} />)
    for (const a of within(menu()).getAllByRole('link')) {
      expect(a).toHaveClass('max-lg:min-h-12')
      expect(a.querySelector('svg.lg\\:hidden')).not.toBeNull()
    }
  })

  it('AC-6: a changed section has a dot and says "unsaved changes"', () => {
    render(<SectionMenu open={null} marks={{ box: 'changed' }} />)
    expect(link('box')).toHaveAccessibleName('Box unsaved changes')
    expect(within(link('box')).getByText('unsaved changes')).toHaveClass('sr-only')
    expect(link('box').querySelector('.rounded-full')).toHaveAttribute('aria-hidden', 'true')
    expect(link('box').querySelector('.text-destructive')).toBeNull()
    expect(link('matching')).toHaveAccessibleName('Matching')
    expect(link('matching').querySelector('.rounded-full')).toBeNull()
  })

  it('AC-6: a section that stops Save has a warning icon and "needs a correction" in place of the dot', () => {
    render(<SectionMenu open={null} marks={{ privacy: 'blocked' }} />)
    expect(within(link('privacy')).getByText('needs a correction')).toHaveClass('sr-only')
    expect(within(link('privacy')).queryByText('unsaved changes')).toBeNull()
    expect(link('privacy').querySelector('svg.text-destructive')).toHaveAttribute('aria-hidden', 'true')
    expect(link('privacy').querySelector('.rounded-full')).toBeNull()
  })
})
