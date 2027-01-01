// Spec 0098 (AC-7 to AC-11): "Go to page", through the real frame.
import { frame, renderFrame, resetFrame } from '../../test-utils/adminFrame'
import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '../../admin-web-components'
import { makeStore } from '../../redux/store'
import { createI18n } from '../../i18n/createI18n'
import { DefaultLayout } from './DefaultLayout'

beforeEach(() => {
  jest.restoreAllMocks()
  resetFrame()
})

// Sends the keys to `target`. False means the browser's own action was stopped (preventDefault).
const keys = (target: Element | Window = document.body, init: Partial<KeyboardEventInit> = {}) =>
  fireEvent.keyDown(target, { key: 'k', ctrlKey: true, ...init })

const palette = () => document.querySelector<HTMLElement>('[data-go-to-page]')
const field = () => within(palette() as HTMLElement).getByRole('combobox')
const options = () => within(palette() as HTMLElement).queryAllByRole('option')
const names = () => options().map((option) => option.textContent)
const marked = () => options().filter((option) => option.getAttribute('aria-selected') === 'true').map((o) => o.textContent)
const type = (text: string) => fireEvent.change(field(), { target: { value: text } })
const desktopButton = () => document.querySelector<HTMLElement>('[aria-keyshortcuts]') as HTMLElement

// GoToPage is loaded lazily through next/dynamic (spec 0120, AC-11). Wait for its code once before
// all tests so every test sees the list immediately in any order, including single-test `-t` runs.
beforeAll(async () => {
  resetFrame()
  const view = renderFrame()
  keys()
  await waitFor(() => expect(palette()).not.toBeNull())
  view.unmount()
})

describe('typing a name (AC-9, AC-10)', () => {
  const open = (language: 'en' | 'el') => {
    renderFrame(undefined, { language })
    keys()
  }

  it.each([
    ['χρε'],
    ['ΧΡΈ'],
    ['  χρεώ  '],
    ['ΧΡΕΩΣΕΙΣ'],
    ['χρεώσεις'],
    // The other keyboard left on: the same physical keys in Latin.
    ['xre'],
    ['XREV'],
  ])('in Greek, "%s" finds Χρεώσεις only, marked', (typed) => {
    open('el')
    type(typed)
    expect(names()).toEqual(['Χρεώσεις'])
    expect(marked()).toEqual(['Χρεώσεις'])
  })

  it('in Greek, a whole name typed with the keyboard on Latin still matches, the final ς key (W) included', () => {
    open('el')
    type('xrevseiw')
    expect(names()).toEqual(['Χρεώσεις'])
  })

  it('in Greek, the accent key (;) typed with the keyboard on Latin is passed over', () => {
    open('el')
    type('xre;v')
    expect(names()).toEqual(['Χρεώσεις'])
  })

  it('in English, a name typed with the Greek keyboard on matches, its "w" (the ς key) included', () => {
    open('en')
    type('ρεωιεςσ')
    expect(names()).toEqual(['Reviews'])
  })

  // A screen reader learns which row Enter opens from the field's aria-activedescendant.
  const pointsAtMarked = () =>
    waitFor(() => {
      const row = options().find((option) => option.getAttribute('aria-selected') === 'true')
      expect(row?.id).toBeTruthy()
      expect(field().getAttribute('aria-activedescendant')).toBe(row?.id)
    })

  it('points the field at the marked row as soon as the list opens', async () => {
    open('en')
    await pointsAtMarked()
    expect(marked()).toEqual(['Dispatch'])
  })

  it('points the field at the marked row after a letter is deleted', async () => {
    open('en')
    type('set')
    await pointsAtMarked()
    type('se')
    await pointsAtMarked()
    expect(marked()).toEqual([names()[0]])
    type('')
    await pointsAtMarked()
    expect(marked()).toEqual(['Dispatch'])
  })

  it('dialytika do not matter', () => {
    open('el')
    type('προϊοντων')
    expect(names()).toEqual(['Αναφορές προϊόντων'])
    type('ΠΡΟΙΌΝΤ')
    expect(names()).toEqual(['Αναφορές προϊόντων'])
  })

  it('"σοσ" finds SOS with the Greek keyboard on', () => {
    open('el')
    type('σοσ')
    expect(names()).toEqual(['SOS'])
  })

  it('looks in the language on show only', () => {
    open('en')
    type('χρε')
    expect(names()).toEqual([])
    type('charg')
    expect(names()).toEqual(['Charges'])
  })

  it('drops the groups with nothing left and marks the first page left', () => {
    open('en')
    type('set')
    const list = within(palette() as HTMLElement)
    expect(names()).toEqual(['Settings'])
    expect(list.getByText('Co-op')).toBeInTheDocument()
    expect(list.queryByText('People')).toBeNull()
    expect(list.queryByText('Run the day')).toBeNull()
    type('re')
    expect(names().length).toBeGreaterThan(1)
    expect(marked()).toEqual([names()[0]])
  })

  it('says "No page matches" in a status box that is there from the start, and Enter does nothing', () => {
    open('en')
    const status = within(palette() as HTMLElement).getByRole('status')
    expect(status).toHaveTextContent('')
    type('zzzz')
    expect(within(palette() as HTMLElement).getByRole('status')).toBe(status)
    expect(status).toHaveTextContent(/^No page matches$/)
    expect(within(palette() as HTMLElement).getAllByText('No page matches')).toHaveLength(1)
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(frame.push).not.toHaveBeenCalled()
    expect(palette()).not.toBeNull()
  })

  it('has its title, field and empty sentence in Greek', () => {
    open('el')
    expect(within(palette() as HTMLElement).getByRole('heading', { name: 'Μετάβαση σε σελίδα' })).toBeInTheDocument()
    expect(field()).toHaveAttribute('placeholder', 'Μετάβαση σε σελίδα')
    type('zzzz')
    expect(within(palette() as HTMLElement).getByRole('status')).toHaveTextContent('Καμία σελίδα δεν ταιριάζει')
  })
})

describe('the keys (AC-7)', () => {
  const onPlatform = (platform: string) => jest.spyOn(window.navigator, 'platform', 'get').mockReturnValue(platform)

  it.each([
    ['Ctrl K', {}],
    ['Ctrl K with Caps Lock', { key: 'K' }],
    ['Ctrl κ, the Greek keyboard on', { key: 'κ' }],
  ])('%s opens, and stops the browser', (_, init) => {
    renderFrame()
    expect(keys(document.body, init)).toBe(false)
    expect(palette()).not.toBeNull()
  })

  it.each([
    ['Shift', { shiftKey: true }],
    ['Alt', { altKey: true }],
    ['the Windows key', { metaKey: true }],
    ['no modifier', { ctrlKey: false }],
    ['⌘ on a computer that is no Mac', { ctrlKey: false, metaKey: true }],
    ['another letter', { key: 'j' }],
  ])('with %s it neither opens nor stops the browser', (_, init) => {
    onPlatform('Linux x86_64')
    renderFrame()
    expect(keys(document.body, init)).toBe(true)
    expect(palette()).toBeNull()
  })

  it('on a Mac ⌘K opens and Ctrl K is left alone, and the button says ⌘K', () => {
    onPlatform('MacIntel')
    renderFrame()
    expect(desktopButton()).toHaveTextContent('⌘K')
    expect(desktopButton()).toHaveAttribute('aria-keyshortcuts', 'Meta+K')
    expect(keys()).toBe(true)
    expect(palette()).toBeNull()
    expect(keys(document.body, { ctrlKey: false, metaKey: true })).toBe(false)
    expect(palette()).not.toBeNull()
  })

  it('elsewhere the button says Ctrl K', () => {
    onPlatform('Win32')
    renderFrame()
    expect(desktopButton()).toHaveTextContent('Ctrl K')
    expect(desktopButton()).toHaveAttribute('aria-keyshortcuts', 'Control+K')
  })

  const untouched = () => {
    expect(keys()).toBe(true)
    expect(palette()).toBeNull()
  }

  it('does nothing under an alert dialog', () => {
    renderFrame(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Sure?</AlertDialogTitle>
          <AlertDialogDescription>Body</AlertDialogDescription>
        </AlertDialogContent>
      </AlertDialog>,
    )
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    untouched()
  })

  it('does nothing while the phone menu is open', () => {
    renderFrame()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    untouched()
  })

  it('does nothing while a select list is open', () => {
    renderFrame(
      <Select open>
        <SelectTrigger aria-label="pick">x</SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    )
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    untouched()
  })

  it('does nothing while a menu is open', () => {
    renderFrame(
      <DropdownMenu open>
        <DropdownMenuTrigger>more</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    )
    expect(screen.getByRole('menu')).toBeInTheDocument()
    untouched()
  })

  it('pressed again while open, stops the browser and leaves the list, the text and the marked row as they were', () => {
    renderFrame()
    keys()
    type('re')
    fireEvent.keyDown(field(), { key: 'ArrowDown' })
    fireEvent.keyDown(field(), { key: 'ArrowDown' })
    const before = marked()
    expect(before).not.toEqual([names()[0]])
    expect(keys(field())).toBe(false)
    expect(marked()).toEqual(before)
    expect(field()).toHaveValue('re')
    expect(document.querySelectorAll('[data-go-to-page]')).toHaveLength(1)
  })

  it('stops listening when the frame leaves the page', () => {
    const view = renderFrame()
    view.unmount()
    expect(keys(window)).toBe(true)
  })
})

describe('choosing, closing and the focus (AC-10, AC-11)', () => {
  it('arrows move, Enter opens the marked page, and the focus goes to main', async () => {
    renderFrame()
    desktopButton().focus()
    fireEvent.click(desktopButton())
    fireEvent.keyDown(field(), { key: 'ArrowDown' })
    fireEvent.keyDown(field(), { key: 'ArrowDown' })
    fireEvent.keyDown(field(), { key: 'ArrowUp' })
    expect(marked()).toEqual(['Deliveries'])
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(frame.push).toHaveBeenCalledTimes(1)
    expect(frame.push).toHaveBeenCalledWith('/deliveries')
    expect(palette()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')))
  })

  it('a click opens the page', () => {
    renderFrame()
    keys()
    fireEvent.click(within(palette() as HTMLElement).getByRole('option', { name: 'Charges' }))
    expect(frame.push).toHaveBeenCalledWith('/charges')
    expect(palette()).toBeNull()
  })

  it('choosing the page already open only closes, and the focus goes back where it was', async () => {
    frame.pathname = '/charges'
    renderFrame()
    desktopButton().focus()
    fireEvent.click(desktopButton())
    fireEvent.click(within(palette() as HTMLElement).getByRole('option', { name: 'Charges' }))
    expect(palette()).toBeNull()
    expect(frame.push).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(desktopButton()))
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(field(), { key: 'Escape' })],
    ['the X', () => fireEvent.click(within(palette() as HTMLElement).getByRole('button', { name: 'Close' }))],
  ])('%s closes without a choice and gives the focus back to the button', async (_, close) => {
    renderFrame()
    desktopButton().focus()
    fireEvent.click(desktopButton())
    await waitFor(() => expect(document.activeElement).toBe(field()))
    close()
    expect(palette()).toBeNull()
    expect(frame.push).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(desktopButton()))
  })

  // What a browser does with a key on a button: Enter clicks on the way down, Space on the way up, unless stopped.
  const press = (button: HTMLElement, key: 'Enter' | ' ') => {
    const down = fireEvent.keyDown(button, { key })
    const up = key === ' ' ? fireEvent.keyUp(button, { key }) : true
    if (down && up) fireEvent.click(button)
  }

  it.each([
    ['Enter', 'Enter' as const],
    ['Space', ' ' as const],
  ])('%s on the X closes and opens no page', (_, key) => {
    // Another page than the marked first row, so opening it would show.
    frame.pathname = '/charges'
    renderFrame()
    keys()
    const x = within(palette() as HTMLElement).getByRole('button', { name: 'Close' })
    x.focus()
    press(x, key)
    expect(frame.push).not.toHaveBeenCalled()
    expect(palette()).toBeNull()
  })

  it('opened by keys from a field, Escape gives the field the focus back with its text', async () => {
    renderFrame(<input aria-label="draft" defaultValue="half written" />)
    const draft = screen.getByRole('textbox', { name: 'draft' })
    draft.focus()
    keys(draft)
    await waitFor(() => expect(document.activeElement).toBe(field()))
    fireEvent.keyDown(field(), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(draft))
    expect(draft).toHaveValue('half written')
  })

  it("the phone bar's search button opens it and gets the focus back", async () => {
    renderFrame()
    const search = screen.getAllByRole('button', { name: 'Go to page' }).find((b) => !b.hasAttribute('aria-keyshortcuts')) as HTMLElement
    search.focus()
    fireEvent.click(search)
    expect(palette()).not.toBeNull()
    fireEvent.keyDown(field(), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(search))
  })

  it('always opens empty', () => {
    renderFrame()
    keys()
    type('charg')
    fireEvent.keyDown(field(), { key: 'Escape' })
    keys()
    expect(field()).toHaveValue('')
    expect(options()).toHaveLength(19)
    expect(marked()).toEqual(['Dispatch'])
  })

  // As in the app: every page is its own component and draws its own frame, so choosing a page makes the frame again a
  // moment after the list has closed (spec 0098, "Build notes"). The focus must still end on the new page's main.
  it('after a choice the focus is on the main of the page that opens', async () => {
    const Dispatch = () => <DefaultLayout>Dispatch page</DefaultLayout>
    const Charges = () => <DefaultLayout>Charges page</DefaultLayout>
    function App() {
      const [page, setPage] = useState<'dispatch' | 'charges'>('dispatch')
      // The page's code arrives after a moment, as a real route change does; the promise resolves once it is drawn.
      frame.push = jest.fn(
        () =>
          new Promise<void>((done) =>
            setTimeout(() => {
              act(() => setPage('charges'))
              done()
            }, 20),
          ),
      )
      return page === 'dispatch' ? <Dispatch /> : <Charges />
    }
    render(
      <Provider store={makeStore()}>
        <I18nextProvider i18n={createI18n('en')}>
          <App />
        </I18nextProvider>
      </Provider>,
    )
    keys()
    fireEvent.click(within(palette() as HTMLElement).getByRole('option', { name: 'Charges' }))
    await screen.findByText('Charges page')
    // The tag first: on a failure this prints one word instead of the whole page.
    await waitFor(() => expect(document.activeElement?.tagName).toBe('MAIN'))
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })
})
