import React from 'react'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import { ListBody } from './ListBody'

// Spec 0099 (AC-11 to AC-13): for every mix of what a query can say, exactly one state shows.
type Mix = { answered: boolean; broken: boolean; isFetching: boolean; isEmpty: boolean; filtered: boolean; urgent: boolean }

const flags: (keyof Mix)[] = ['answered', 'broken', 'isFetching', 'isEmpty', 'filtered', 'urgent']
const MIXES: Mix[] = Array.from({ length: 2 ** flags.length }, (_, n) =>
  Object.fromEntries(flags.map((flag, bit) => [flag, !!(n & (1 << bit))])) as Mix,
)

function show(mix: Mix, more: { canRetry?: boolean; refetch?: () => void; onClear?: () => void } = {}) {
  return render(
    <ListBody
      query={{
        currentData: mix.answered ? {} : undefined,
        error: mix.broken ? { status: 500 } : undefined,
        isFetching: mix.isFetching,
        fulfilledTimeStamp: mix.answered ? Date.parse('2026-12-23T18:14:00Z') : undefined,
        refetch: more.refetch ?? (() => {}),
      }}
      label="Things"
      isEmpty={mix.isEmpty}
      empty="No things yet."
      failed="Could not load the things."
      onClearFilters={mix.filtered ? (more.onClear ?? (() => {})) : undefined}
      urgent={mix.urgent}
      canRetry={more.canRetry}
    >
      <p>the rows</p>
    </ListBody>,
  )
}

const shown = () => ({
  loading: !!screen.queryByText('Loading…'),
  failed: !!screen.queryByText(/Could not load the things\./),
  stale: !!screen.queryByText(/Could not refresh\./),
  none: !!screen.queryByText('No things yet.'),
  noMatch: !!screen.queryByText('Nothing matches'),
  rows: !!screen.queryByText('the rows'),
})

it.each(MIXES.map((mix) => [flags.filter((flag) => mix[flag]).join(' ') || 'nothing set', mix] as const))('%s', (_name, mix) => {
  show(mix)
  const rows = mix.answered && !mix.isEmpty
  // A failed refresh over an empty list keeps "none" under the yellow line; only the open SOS list hides it.
  const nothing = mix.answered && mix.isEmpty && (!mix.broken || !mix.urgent)
  expect(shown()).toEqual({
    loading: !mix.answered && !mix.broken,
    failed: mix.broken && (!mix.answered || mix.urgent),
    stale: mix.broken && mix.answered && !mix.urgent,
    none: nothing && !mix.filtered,
    noMatch: nothing && mix.filtered,
    rows,
  })
  // A failed load interrupts; a failed refresh is only mentioned, except on SOS.
  expect(screen.queryAllByRole('alert')).toHaveLength(mix.broken && (!mix.answered || mix.urgent) ? 1 : 0)
  expect(screen.queryAllByRole('button', { name: 'Try again' })).toHaveLength(mix.broken ? 1 : 0)
  // The box can always take the focus; it has a role and a name of its own only while the list is not in it.
  const box = screen.queryByRole('group', { name: 'Things' })
  if (rows) expect(box).toBeNull()
  else expect(box).toHaveAttribute('tabindex', '-1')
  // The yellow line stands above what says there is nothing.
  if (nothing && mix.broken) {
    const line = screen.getByRole('status')
    const under = screen.getByText(mix.filtered ? 'Nothing matches' : 'No things yet.')
    expect(line.compareDocumentPosition(under) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }
  if (nothing && mix.filtered) expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
})

const broken: Mix = { answered: false, broken: true, isFetching: false, isEmpty: false, filtered: false, urgent: false }

describe('the time of the last answer beside a failed refresh', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  const line = (now: string, stamp: string, language: 'en' | 'el' = 'en', urgent = false) => {
    jest.useFakeTimers({ now: new Date(now) })
    const i18n = createI18n(language)
    render(
      <I18nextProvider i18n={i18n}>
        <ListBody
          query={{ currentData: {}, error: {}, isFetching: false, fulfilledTimeStamp: Date.parse(stamp), refetch: () => {} }}
          label="Things"
          isEmpty={false}
          empty="No things yet."
          failed="Could not load the things."
          urgent={urgent}
        >
          <p>the rows</p>
        </ListBody>
      </I18nextProvider>,
    )
    return screen.getByRole(urgent ? 'alert' : 'status').querySelector('span')!.textContent
  }

  it.each([false, true])('is the time alone for an answer of today, in Athens time (SOS: %s)', (urgent) => {
    const first = urgent ? 'Could not load the things.' : 'Could not refresh.'
    expect(line('2026-12-23T20:00:00Z', '2026-12-23T18:14:00Z', 'en', urgent)).toBe(`${first} Shown as of 20:14.`)
  })

  it.each([
    // Both on 23 December in UTC, but midnight has passed in Athens.
    ['the evening before', '2026-12-23T23:00:00Z', '2026-12-23T21:30:00Z', '2026-12-23T21:30:00Z'],
    ['days before', '2026-12-23T12:00:00Z', '2026-12-20T18:14:00Z', '2026-12-20T18:14:00Z'],
  ])('has the day too when the answer is from %s', (_name, now, stamp) => {
    expect(line(now, stamp)).toBe(`Could not refresh. Shown as of ${formatDateTime(new Date(stamp), 'en')}.`)
    expect(formatDateTime(new Date(stamp), 'en')).toMatch(/2[03]\/12\/2026/)
  })

  it('has no day when only UTC, not Athens, says it is another one', () => {
    // 00:30 and 12:00 on 24 December in Athens.
    expect(line('2026-12-24T10:00:00Z', '2026-12-23T22:30:00Z')).toBe('Could not refresh. Shown as of 00:30.')
  })

  it('says "από τη" at one o’clock in Greek, "από τις" at other times and before a date', () => {
    const at = (stamp: string) => {
      const words = line('2026-12-23T18:00:00Z', stamp, 'el')
      cleanup()
      return words
    }
    expect(at('2026-12-22T23:14:00Z')).toBe('Δεν ανανεώθηκε. Εικόνα από τη 01:14.')
    expect(at('2026-12-23T00:14:00Z')).toBe('Δεν ανανεώθηκε. Εικόνα από τις 02:14.')
    // One o'clock of the day before: the date comes first, and takes "τις".
    expect(at('2026-12-21T23:14:00Z')).toBe(`Δεν ανανεώθηκε. Εικόνα από τις ${formatDateTime(new Date('2026-12-21T23:14:00Z'), 'el')}.`)
  })
})

it('Try again is dimmed while a try runs, and not otherwise', () => {
  const idle = show(broken)
  const button = () => screen.getByRole('button', { name: 'Try again' })
  expect(button()).toHaveAttribute('aria-disabled', 'false')
  idle.unmount()
  show({ ...broken, isFetching: true })
  expect(button()).toHaveAttribute('aria-disabled', 'true')
  // The look follows the attribute, since the button is not `disabled` (it keeps the focus).
  expect(button()).toHaveClass('aria-disabled:opacity-50', 'aria-disabled:cursor-default')
  expect(button()).not.toBeDisabled()
})

describe('the box keeps its height while the next page loads', () => {
  let tall: jest.SpyInstance
  beforeEach(() => {
    // jsdom lays nothing out, so the height is made up.
    tall = jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(480)
  })
  afterEach(() => tall.mockRestore())

  const body = (state: 'loading' | 'answered' | 'failed') => (
    <ListBody
      query={{
        currentData: state === 'answered' ? {} : undefined,
        error: state === 'failed' ? {} : undefined,
        isFetching: state === 'loading',
        refetch: () => {},
      }}
      label="Things"
      isEmpty={false}
      empty="No things yet."
      failed="Could not load the things."
    >
      <p>the rows</p>
    </ListBody>
  )

  it.each(['answered', 'failed'] as const)('until the page is %s, and then no longer', (end) => {
    const { container, rerender } = render(body('answered'))
    const box = container.firstElementChild as HTMLElement
    expect(box.style.minHeight).toBe('')
    rerender(body('loading'))
    expect(box.style.minHeight).toBe('480px')
    // The next draw of the same wait does not forget it.
    tall.mockReturnValue(100)
    rerender(body('loading'))
    expect(box.style.minHeight).toBe('480px')
    rerender(body(end))
    expect(box.style.minHeight).toBe('')
  })

  it('a first load has no height to keep', () => {
    const { container } = render(body('loading'))
    expect((container.firstElementChild as HTMLElement).style.minHeight).toMatch(/^0(px)?$/)
  })
})

it.each([false, true])('Try again (rows on screen: %s) asks once, and hands the focus to the list', (answered) => {
  const refetch = jest.fn()
  show({ ...broken, answered }, { refetch })
  const again = screen.getByRole('button', { name: 'Try again' })
  again.focus()
  fireEvent.click(again)
  expect(refetch).toHaveBeenCalledTimes(1)
  // The box, which has no name once the rows stand in it.
  expect(document.activeElement).toHaveAttribute('tabindex', '-1')
  expect(document.activeElement).toContainElement(again)
})

it('a refusal that would come back the same has no Try again', () => {
  show(broken, { canRetry: false })
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load the things.')
  expect(screen.queryByRole('button')).toBeNull()
})

it('Clear filters calls back and hands the focus to the list', () => {
  const onClear = jest.fn()
  show({ ...broken, broken: false, answered: true, isEmpty: true, filtered: true }, { onClear })
  const clear = screen.getByRole('button', { name: 'Clear filters' })
  clear.focus()
  fireEvent.click(clear)
  expect(onClear).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('group', { name: 'Things' })).toHaveFocus()
})
