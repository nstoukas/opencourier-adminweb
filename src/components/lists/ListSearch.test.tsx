import React from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { ListSearch } from './ListFilters'
import { SEARCH_DELAY_MS, useListSearch } from './useListPage'

// The one search box (spec 0099, AC-7). The promises of row 106's RestaurantSearch and of the shared debounce
// hook it used live here now: wait 300 ms after the last key, send the trimmed text (undefined for nothing), and
// change nothing when the search did not change.
const seen = jest.fn()

// A page in small: the hook holds the text, the box shows it.
function Box() {
  const { text, setText, search } = useListSearch()
  seen(search)
  return <ListSearch label="Search restaurants" placeholder="Name, street or email" text={text} onChange={setText} />
}

const box = () => screen.getByRole('searchbox', { name: 'Search restaurants' })
const type = (value: string) => fireEvent.change(box(), { target: { value } })
const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms)
  })
// What the page would ask with, each time it changed.
const sent = () => seen.mock.calls.map(([search]) => search).filter((search, i, all) => i > 0 && search !== all[i - 1])

describe('ListSearch with useListSearch (spec 0099, AC-7)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    seen.mockClear()
  })

  afterEach(() => {
    jest.runOnlyPendingTimers()
    jest.useRealTimers()
  })

  it('is a search box with its label, placeholder, at most 100 characters, empty and with no clear button', () => {
    render(<Box />)
    expect(box()).toHaveAttribute('type', 'search')
    expect(box()).toHaveAttribute('placeholder', 'Name, street or email')
    expect(box()).toHaveAttribute('maxLength', '100')
    expect(box()).toHaveValue('')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('waits 300 ms after the last key, not once per key', () => {
    expect(SEARCH_DELAY_MS).toBe(300)
    render(<Box />)
    for (const text of ['n', 'no', 'nos']) {
      type(text)
      wait(100)
    }
    type('nosh')
    wait(299)
    expect(sent()).toEqual([])
    wait(1)
    expect(sent()).toEqual(['nosh'])
  })

  it('sends the text trimmed, and nothing again when only the spaces changed', () => {
    render(<Box />)
    type('  Νόσης Ιάσονος  ')
    wait(300)
    type('Νόσης Ιάσονος ')
    wait(300)
    expect(sent()).toEqual(['Νόσης Ιάσονος'])
  })

  it('sends undefined when the box is cleared or holds only spaces, and nothing for spaces typed first', () => {
    render(<Box />)
    type('   ')
    wait(300)
    expect(sent()).toEqual([])
    type('nosh')
    wait(300)
    type('   ')
    wait(300)
    type('nosh')
    wait(300)
    type('')
    wait(300)
    expect(sent()).toEqual(['nosh', undefined, 'nosh', undefined])
  })

  it('the clear button empties the search at once, goes away, and leaves the keyboard in the box', () => {
    render(<Box />)
    type('nosh')
    wait(300)
    const clear = screen.getByRole('button', { name: 'Clear the search' })
    clear.focus()
    fireEvent.click(clear)
    expect(box()).toHaveValue('')
    expect(box()).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Clear the search' })).toBeNull()
    wait(300)
    expect(sent()).toEqual(['nosh', undefined])
  })

  it('names the clear button in Greek too', () => {
    const el = createI18n('el')
    render(
      <I18nextProvider i18n={el}>
        <Box />
      </I18nextProvider>,
    )
    type('nosh')
    expect(screen.getByRole('button', { name: el.t('components.list.clearSearch') })).toBeInTheDocument()
    expect(el.t('components.list.clearSearch')).not.toBe('Clear the search')
  })
})
