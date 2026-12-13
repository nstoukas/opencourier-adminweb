import React from 'react'
import { render } from '@testing-library/react'
import { DetailList } from './DetailList'

describe('DetailList component', () => {
  it('renders a dl with one dt/dd pair per item in order', () => {
    const items = [
      { label: 'First Label', value: 'First Value' },
      { label: 'Second Label', value: 'Second Value' },
      { label: 'Third Label', value: 'Third Value' },
    ]

    const { container } = render(<DetailList items={items} />)
    const dl = container.querySelector('dl')
    expect(dl).not.toBeNull()

    const dts = container.querySelectorAll('dt')
    const dds = container.querySelectorAll('dd')

    expect(dts).toHaveLength(3)
    expect(dds).toHaveLength(3)

    expect(dts[0]?.textContent).toBe('First Label')
    expect(dds[0]?.textContent).toBe('First Value')

    expect(dts[1]?.textContent).toBe('Second Label')
    expect(dds[1]?.textContent).toBe('Second Value')

    expect(dts[2]?.textContent).toBe('Third Label')
    expect(dds[2]?.textContent).toBe('Third Value')
  })

  it('renders null, undefined, and empty string as an em dash', () => {
    const items = [
      { label: 'Null Value', value: null },
      { label: 'Undefined Value', value: undefined },
      { label: 'Empty String Value', value: '' },
    ]

    const { container } = render(<DetailList items={items} />)
    const dds = container.querySelectorAll('dd')

    expect(dds[0]?.textContent).toBe('—')
    expect(dds[1]?.textContent).toBe('—')
    expect(dds[2]?.textContent).toBe('—')
  })

  it('renders numeric 0 as "0" and never as an em dash', () => {
    const items = [
      { label: 'Zero Value', value: 0 },
      { label: 'Non-zero Value', value: 42 },
    ]

    const { container } = render(<DetailList items={items} />)
    const dds = container.querySelectorAll('dd')

    expect(dds[0]?.textContent).toBe('0')
    expect(dds[0]?.textContent).not.toBe('—')
    expect(dds[1]?.textContent).toBe('42')
  })

  it('adds font-mono class to dd only when mono is true', () => {
    const items = [
      { label: 'Standard Text', value: 'Plain text', mono: false },
      { label: 'Code or ID', value: 'dlv_12345', mono: true },
      { label: 'Default Mono Omitted', value: 'Default plain' },
    ]

    const { container } = render(<DetailList items={items} />)
    const dds = container.querySelectorAll('dd')

    expect(dds[0]?.className).not.toContain('font-mono')
    expect(dds[1]?.className).toContain('font-mono')
    expect(dds[2]?.className).not.toContain('font-mono')
  })

  it('applies custom className to the dl container', () => {
    const { container } = render(<DetailList items={[]} className="custom-test-class" />)
    const dl = container.querySelector('dl')
    expect(dl?.className).toContain('custom-test-class')
  })
})

// Row 235 (the notes the rider sees are said once, adminweb half): the delivery page drew a two line note
// ("Floor: 2 · Doorbell: X", a line break, then the restaurant's note) as one run on line. Every value now keeps its
// line breaks (`whitespace-pre-line`); the review's ruling accepts that for every DetailList value, not only notes.
// JSDOM applies no Tailwind CSS, so the class is what can be checked here; the drawn two lines are a browser check.
describe('DetailList keeps line breaks (row 235)', () => {
  // The shape request-web's composeAdminNote stores in dropoffNotes: admin's line, "\n", the restaurant's note.
  const TWO_LINE_NOTE = 'Floor: 2 · Doorbell: Papadopoulou\nRing twice, the stairs are on the left'

  it('gives a value with a line break the whitespace-pre-line class', () => {
    const { container } = render(<DetailList items={[{ label: 'Notes', value: TWO_LINE_NOTE }]} />)
    const dd = container.querySelector('dd')

    expect(dd?.classList.contains('whitespace-pre-line')).toBe(true)
  })

  it('passes the line break through to the page unchanged, so pre-line has one to keep', () => {
    const { container } = render(<DetailList items={[{ label: 'Notes', value: TWO_LINE_NOTE }]} />)
    const dd = container.querySelector('dd')

    expect(dd?.textContent).toBe(TWO_LINE_NOTE)
    expect(dd?.textContent?.split('\n')).toEqual([
      'Floor: 2 · Doorbell: Papadopoulou',
      'Ring twice, the stairs are on the left',
    ])
  })

  it('keeps a Greek note with a line break the same way', () => {
    const greek = 'Όροφος 2\nΧτυπήστε δύο φορές'
    const { container } = render(<DetailList items={[{ label: 'Σημειώσεις', value: greek }]} />)
    const dd = container.querySelector('dd')

    expect(dd?.classList.contains('whitespace-pre-line')).toBe(true)
    expect(dd?.textContent).toBe(greek)
  })

  // Ruling (web halves): every DetailList value keeps its line breaks, whatever page uses it (courier, restaurant, SOS).
  it('gives every value the class: plain, mono, number, empty and an element', () => {
    const items = [
      { label: 'Plain', value: 'one line' },
      { label: 'Mono', value: 'dlv_12345', mono: true },
      { label: 'Number', value: 7 },
      { label: 'Empty', value: null },
      { label: 'Element', value: <span>inside</span> },
    ]

    const { container } = render(<DetailList items={items} />)
    const dds = Array.from(container.querySelectorAll('dd'))

    expect(dds).toHaveLength(5)
    dds.forEach((dd) => expect(dd.classList.contains('whitespace-pre-line')).toBe(true))
  })

  it('keeps break-words and min-w-0 beside it, so a long word still wraps in its column', () => {
    const { container } = render(<DetailList items={[{ label: 'Notes', value: TWO_LINE_NOTE }]} />)
    const dd = container.querySelector('dd')

    expect(dd?.classList.contains('break-words')).toBe(true)
    expect(dd?.classList.contains('min-w-0')).toBe(true)
  })
})
