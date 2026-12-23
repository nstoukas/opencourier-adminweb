import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { Timeline, type TimelineItem } from './Timeline'

// Spec 0100 (AC-6, AC-7): one timeline look for a delivery's history, an account history, a restaurant's changes and a
// data request's history. The times below are UTC; the page shows Athens time, which is UTC+2 in December.

const item = (id: string, at: string, extra: Partial<TimelineItem> = {}): TimelineItem => ({
  id,
  at,
  title: `Title ${id}`,
  testId: 'row',
  ...extra,
})

// The list items of the timeline, in the order a screen reader meets them.
const rows = () => screen.getAllByRole('listitem')

describe('Timeline (spec 0100, AC-6)', () => {
  it('is an ordered list with one item per event, in the order given, so a screen reader hears how long it is', () => {
    render(
      <Timeline
        spread="hours"
        items={[item('a', '2026-12-01T08:00:00Z'), item('b', '2026-12-01T09:00:00Z'), item('c', '2026-12-01T10:00:00Z')]}
      />,
    )

    const list = screen.getByRole('list')
    expect(list.tagName).toBe('OL')
    expect(rows()).toHaveLength(3)
    expect(rows().map((row) => within(row).getByText(/^Title /).textContent)).toEqual(['Title a', 'Title b', 'Title c'])
  })

  it('shows each part of a line: time, title, who, and the message under it', () => {
    render(
      <Timeline
        spread="hours"
        items={[item('a', '2026-12-01T08:00:00Z', { by: 'by Anna', children: <p>Gate code 12</p> })]}
      />,
    )

    const [row] = rows()
    expect(within(row as HTMLElement).getByText('Title a')).toBeInTheDocument()
    expect(within(row as HTMLElement).getByText('by Anna')).toBeInTheDocument()
    expect(within(row as HTMLElement).getByText('Gate code 12')).toBeInTheDocument()
    const time = (row as HTMLElement).querySelector('time')
    expect(time).toHaveTextContent('10:00')
    expect(time).toHaveAttribute('datetime', '2026-12-01T08:00:00.000Z')
  })

  describe('spread "hours" (a delivery): the day at the first event and at each change of the time shown (AC-7)', () => {
    it('writes a day once for the events of that day', () => {
      render(<Timeline spread="hours" items={[item('a', '2026-12-01T08:00:00Z'), item('b', '2026-12-01T19:00:00Z')]} />)

      expect(screen.getAllByText('01/12/2026')).toHaveLength(1)
      expect(rows()[0]).toHaveTextContent('01/12/2026')
      expect(rows()[1]).not.toHaveTextContent('01/12/2026')
    })

    it('writes the new day where it changes, on Athens time and not on UTC', () => {
      // 21:30Z is 23:30 in Athens, 22:30Z is already 00:30 of the next day. Both are 1 December in UTC.
      render(<Timeline spread="hours" items={[item('a', '2026-12-01T21:30:00Z'), item('b', '2026-12-01T22:30:00Z')]} />)

      expect(rows()[0]).toHaveTextContent('01/12/2026')
      expect(rows()[1]).toHaveTextContent('02/12/2026')
    })

    it('writes a day twice when a late step from the day before stands after a step of today', () => {
      render(
        <Timeline
          spread="hours"
          items={[
            item('a', '2026-12-01T20:00:00Z'),
            item('b', '2026-12-02T08:00:00Z'),
            // Saved after "b" but tapped the evening before: it keeps its own day.
            item('late', '2026-12-01T20:30:00Z'),
            item('d', '2026-12-02T09:00:00Z'),
          ]}
        />,
      )

      expect(screen.getAllByText('01/12/2026')).toHaveLength(2)
      expect(screen.getAllByText('02/12/2026')).toHaveLength(2)
      expect(rows()[2]).toHaveTextContent('01/12/2026')
      // The order is the order given: nothing is sorted by time.
      expect(rows()[2]).toHaveTextContent('Title late')
    })
  })

  describe('spread "days" (an account): day and time at each event', () => {
    it('writes the day on every line, also when two are of the same day', () => {
      render(<Timeline spread="days" items={[item('a', '2026-12-01T08:00:00Z'), item('b', '2026-12-01T09:00:00Z')]} />)

      const times = rows().map((row) => row.querySelector('time')?.textContent)
      expect(times).toEqual(['01/12/2026 10:00', '01/12/2026 11:00'])
    })
  })

  describe('tone: the dot only repeats what the words say (AC-7)', () => {
    it('gives a failed line a red dot, a done line a green one, and the rest neither', () => {
      render(
        <Timeline
          spread="hours"
          items={[
            item('failed', '2026-12-01T08:00:00Z', { tone: 'failed', title: 'Did not take effect' }),
            item('done', '2026-12-01T09:00:00Z', { tone: 'done' }),
            item('plain', '2026-12-01T10:00:00Z'),
          ]}
        />,
      )

      const [failed, done, plain] = rows()
      expect(failed?.querySelector('.bg-destructive')).not.toBeNull()
      expect(done?.querySelector('.bg-success')).not.toBeNull()
      expect(done?.querySelector('.bg-destructive')).toBeNull()
      expect(plain?.querySelector('.bg-destructive, .bg-success')).toBeNull()
      // The dot is hidden from a screen reader, so the words are what carry the failure.
      expect(failed?.querySelector('.bg-destructive')?.closest('[aria-hidden="true"]')).not.toBeNull()
      expect(failed).toHaveTextContent('Did not take effect')
    })
  })
})
