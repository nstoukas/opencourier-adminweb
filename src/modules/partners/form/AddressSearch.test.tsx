// Spec 0105 (AC-8, AC-9): the search box of the pickup point. The real component over a real Redux store and the real
// RTK Query; only the server's answers are faked. listPages goes first: its fakes must be in place before the rest.
import { fail, held, pass, resetListPages, server, showPage } from '../../../test-utils/listPages'
import React from 'react'
import { fireEvent, screen, within } from '@testing-library/react'
import type { AddressPartsAdminDto, AddressSearchResultAdminDto } from '../../../backend-admin-sdk'
import type { Language } from '../../../i18n/language'
import { AddressSearch } from './AddressSearch'

const WORDS = {
  en: {
    label: 'Search for an address',
    button: 'Search',
    results: 'Places found',
    one: '1 place found. Choose it above.',
    two: '2 places found. Choose one above.',
    none: 'Nothing found in our area. Try the street alone, or fill in the boxes and move the map.',
    unavailable: 'The address search does not answer. Fill in the boxes and move the map.',
    tooMany: 'Too many searches. Wait a minute and try again.',
    checkPin: 'The map has no number for this street, so yours was kept. Check that the pin stands at the entrance.',
  },
  el: {
    label: 'Αναζήτηση διεύθυνσης',
    button: 'Αναζήτηση',
    results: 'Αποτελέσματα',
    one: 'Βρέθηκε 1 διεύθυνση. Επιλέξτε την παραπάνω.',
    two: 'Βρέθηκαν 2 διευθύνσεις. Επιλέξτε μία παραπάνω.',
    none: 'Δεν βρέθηκε στην περιοχή μας. Δοκιμάστε μόνο την οδό, ή συμπληρώστε τα πεδία και μετακινήστε τον χάρτη.',
    unavailable: 'Η αναζήτηση δεν απαντά. Συμπληρώστε τα πεδία και μετακινήστε τον χάρτη.',
    tooMany: 'Πάρα πολλές αναζητήσεις. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.',
    checkPin:
      'Ο χάρτης δεν έχει αριθμούς σε αυτή την οδό, οπότε κρατήθηκε ο δικός σας. Ελέγξτε ότι η καρφίτσα είναι στην είσοδο.',
  },
}

let nextId = 0
function place(address: AddressPartsAdminDto, display_name = 'x'): AddressSearchResultAdminDto {
  nextId += 1
  return { place_id: nextId, lat: '39.36', lon: '22.94', display_name, address }
}
const ERMOU = place({ road: 'Ερμού', house_number: '12', city: 'Βόλος', postcode: '38221' })
const IASONOS = place({ road: 'Ιάσονος', city: 'Βόλος', postcode: '38222' })

const onPick = jest.fn()
const onSubmit = jest.fn()
let locked = false

// The search inside a form, as on the page.
function InAForm() {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <AddressSearch locked={locked} onPick={onPick} />
    </form>
  )
}

const show = (language: Language = 'en') => showPage(InAForm, language)
const input = (language: Language = 'en') => screen.getByLabelText(WORDS[language].label) as HTMLInputElement
const button = (language: Language = 'en') =>
  screen.getByRole('button', { name: new RegExp(`${WORDS[language].button}$`) })
const type = (value: string, language: Language = 'en') => fireEvent.change(input(language), { target: { value } })
// false when the key's own action (sending the form) was stopped.
const enter = (language: Language = 'en') => fireEvent.keyDown(input(language), { key: 'Enter' })
async function search(text: string, language: Language = 'en') {
  type(text, language)
  fireEvent.click(button(language))
  await pass()
}
const asked = () => server.asked('addressSearch.search')
const rows = (language: Language = 'en') =>
  within(screen.getByRole('list', { name: WORDS[language].results })).getAllByRole('button')
const rowAt = (index: number, language: Language = 'en') => rows(language)[index] as HTMLElement
const noList = () => expect(screen.queryByRole('list')).not.toBeInTheDocument()
// The line that says what happened; the spinner in the button is a "status" too while searching.
const status = () => screen.getAllByRole('status').find((element) => element.tagName === 'P') as HTMLElement

beforeEach(() => {
  resetListPages()
  onPick.mockReset()
  onSubmit.mockReset()
  locked = false
  server.answers['addressSearch.search'] = () => [ERMOU, IASONOS]
})
afterEach(() => {
  jest.useRealTimers()
})

describe.each(['en', 'el'] as const)('the search and what it says, in %s (AC-8, AC-9)', (language) => {
  const words = WORDS[language]

  it('searches on the button, without sending the form, and says how many places came', async () => {
    await show(language)

    await search('  Ερμού 12  ', language)

    expect(asked()).toEqual([[{ q: 'Ερμού 12' }]])
    expect(onSubmit).not.toHaveBeenCalled()
    expect(rows(language)).toHaveLength(2)
    expect(status()).toHaveTextContent(words.two)
  })

  it('says one place in the singular', async () => {
    server.answers['addressSearch.search'] = () => [ERMOU]
    await show(language)

    await search('Ερμού', language)

    expect(status()).toHaveTextContent(words.one)
  })

  it('says in words that no place was found', async () => {
    server.answers['addressSearch.search'] = () => []
    await show(language)

    await search('nowhere', language)

    expect(status()).toHaveTextContent(words.none)
    noList()
  })

  it.each([
    ['the address service is down (503)', fail(503)],
    [
      'nothing answers',
      () => {
        throw new TypeError('Failed to fetch')
      },
    ],
  ])('says in words that the search does not answer when %s, and can be tried again', async (_, answer) => {
    server.answers['addressSearch.search'] = answer
    await show(language)

    await search('Ερμού', language)

    expect(status()).toHaveTextContent(words.unavailable)
    noList()
    expect(input(language)).toHaveValue('Ερμού')
    expect(input(language)).not.toHaveAttribute('readonly')

    server.answers['addressSearch.search'] = () => [ERMOU]
    await search('Ερμού', language)

    expect(status()).toHaveTextContent(words.one)
  })

  // The server's 429 is not in the shape the SDK reads, so its status is only in `response.status`.
  it('says in words that there were too many searches', async () => {
    server.answers['addressSearch.search'] = () => {
      throw { name: 'ResponseError', response: { status: 429 } }
    }
    await show(language)

    await search('Ερμού', language)

    expect(status()).toHaveTextContent(words.tooMany)
    noList()
  })

  it('asks to check the pin when the typed number was kept', async () => {
    await show(language)
    await search('Ιάσονος 20', language)

    fireEvent.click(rowAt(1, language))

    expect(status()).toHaveTextContent(words.checkPin)
    expect(input(language)).toHaveValue('Ιάσονος 20')
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ houseNumber: '20', numberFromTyping: true }))
  })
})

describe('Enter and the status line (AC-8, AC-9)', () => {
  it('Enter searches and never sends the form', async () => {
    await show()
    type('Ερμού')

    expect(enter()).toBe(false)
    await pass()

    expect(asked()).toHaveLength(1)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('Enter on an empty box sends neither a search nor the form', async () => {
    await show()
    type('   ')

    expect(enter()).toBe(false)
    fireEvent.click(button())
    await pass()

    expect(asked()).toEqual([])
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('has its line for a screen reader on the page before the search, and keeps that same line', async () => {
    await show()
    const line = status()
    expect(line).toBeEmptyDOMElement()
    // A line taken off the screen is also out of the screen reader's tree. jsdom applies no CSS, so the classes are read.
    expect(line.className).not.toMatch(/hidden|invisible/)

    await search('Ερμού')

    expect(status()).toBe(line)
  })

  it('a second press or Enter while searching sends nothing more', async () => {
    const answer = held()
    server.answers['addressSearch.search'] = answer.answer
    await show()

    await search('Ερμού')
    fireEvent.click(button())
    enter()
    await pass()

    expect(asked()).toHaveLength(1)
    answer.send([ERMOU])
    await pass()
    expect(rows()).toHaveLength(1)
  })
})

describe('the list and choosing (AC-8)', () => {
  it('shows at most five different places, each street over town and postcode, 48 px high', async () => {
    const many = Array.from({ length: 7 }, (_, i) => place({ road: `Οδός Α${i}`, city: 'Βόλος', postcode: '38221' }))
    server.answers['addressSearch.search'] = () => [
      many[0],
      { ...(many[0] as AddressSearchResultAdminDto), place_id: 999 },
      ...many.slice(1),
    ]
    await show()

    await search('Οδός')

    expect(rows()).toHaveLength(5)
    rows().forEach((row, i) => {
      expect(row).toHaveClass('min-h-12')
      expect(row).toHaveAttribute('type', 'button')
      expect(within(row).getByText(`Οδός Α${i}`)).toHaveClass('block')
      expect(within(row).getByText('Βόλος 38221')).toHaveClass('block')
    })
  })

  it('choosing fills from the place, closes the list, shows the choice in the box and keeps the keyboard there', async () => {
    await show()
    await search('ερμου')

    fireEvent.click(rowAt(0))

    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith({
      street: 'Ερμού',
      houseNumber: '12',
      city: 'Βόλος',
      zipCode: '38221',
      countryCode: '',
      latitude: 39.36,
      longitude: 22.94,
      numberFromTyping: false,
    })
    noList()
    expect(input()).toHaveValue('Ερμού 12')
    expect(status()).toBeEmptyDOMElement()
    expect(document.activeElement).toBe(input())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('a chosen place with no street shows its whole line in the box', async () => {
    server.answers['addressSearch.search'] = () => [place({ city: 'Βόλος' }, 'Πλατεία Ελευθερίας')]
    await show()
    await search('Πλατεία')

    fireEvent.click(rowAt(0))

    expect(input()).toHaveValue('Πλατεία Ελευθερίας')
  })

  it('a new search takes the old places off the page at once', async () => {
    await show()
    await search('Ερμού')
    server.answers['addressSearch.search'] = held().answer

    await search('Ιάσονος')

    noList()
    expect(status()).toBeEmptyDOMElement()
  })
})

describe('while the form saves (AC-5)', () => {
  it('cannot be typed in and sends no search', async () => {
    locked = true
    await show()
    expect(input()).toHaveAttribute('readonly')

    await search('Ερμού')
    enter()
    await pass()

    expect(asked()).toEqual([])
  })
})
