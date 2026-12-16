// Spec 0078 (AC-9, decision 46.51): work records are deleted after the co-op's years, so the hours of older days would
// read zero, which is a lie. The server says the first day it still keeps (`keptFrom`, decision 46.55). Both Time worked
// screens refuse a range that starts before it, in words, and ask the server nothing; and when the server refuses, its
// sentence shows in the reader's language.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { CourierTimeWorkedCard } from './CourierTimeWorkedCard'
import { TimeWorkedPage } from './TimeWorkedPage'

const mockAsked = jest.fn()
let mockAnswer: Record<string, unknown> = {}
jest.mock('../../api/timeWorkedApi', () => ({
  useGetTimeWorkedTotalsQuery: (args: unknown) => {
    mockAsked(args)
    return mockAnswer
  },
  useGetCourierTimeWorkedQuery: (args: unknown) => {
    mockAsked(args)
    return mockAnswer
  },
}))

const mockPush = jest.fn()
let mockQuery: Record<string, string> = {}
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery, isReady: true, push: mockPush }) }))

type Language = 'en' | 'el'
const NOT_KEPT = {
  en: 'The hours of these days are no longer kept. Choose later days.',
  el: 'Οι ώρες αυτών των ημερών δεν κρατιούνται πια. Διαλέξτε μεταγενέστερες ημέρες.',
}
const SCREENS = { 'the co-op page': TimeWorkedPage, "a rider's card": () => <CourierTimeWorkedCard courierId="c-1" /> }
type Screen = keyof typeof SCREENS
const BOTH = Object.keys(SCREENS) as Screen[]

function open(which: Screen, language: Language = 'en') {
  const Shown = SCREENS[which]
  const view = render(
    <I18nextProvider i18n={createI18n(language)}>
      <Shown />
    </I18nextProvider>
  )
  return view.container.querySelectorAll<HTMLInputElement>('input[type="date"]')
}

function choose(boxes: NodeListOf<HTMLInputElement>, first: string, last: string) {
  const from = boxes[0]
  const to = boxes[1]
  if (!from || !to) throw new Error('the two day boxes are missing')
  mockAsked.mockClear()
  fireEvent.change(from, { target: { value: first } })
  fireEvent.change(to, { target: { value: last } })
  fireEvent.submit(from.closest('form') as HTMLFormElement)
}

// Whether the range was taken up: the page puts it in the address, the card asks the server for it.
const takenUp = (first: string) =>
  mockPush.mock.calls.some(([to]) => to.query.from === first) || mockAsked.mock.calls.some(([args]) => args.from === first)

// A good answer of the server, for either screen, with no hours in it.
function answer(overrides: Record<string, unknown> = {}) {
  const data = { recordedFrom: null, currencyCode: 'EUR', rows: [], days: [], weeks: [], shifts: [], jobsInNoShift: [], ...overrides }
  return { data, currentData: data, isLoading: false, isFetching: false, isError: false }
}
const refused = {
  currentData: undefined,
  isLoading: false,
  isFetching: false,
  isError: true,
  error: { statusCode: 400, code: 'TIME_WORKED_NOT_KEPT', message: NOT_KEPT.en },
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.useFakeTimers({ now: new Date('2026-12-16T10:00:00Z') })
  mockQuery = {}
  mockAnswer = answer({ keptFrom: '2021-12-17' })
})
afterEach(() => jest.useRealTimers())

describe.each(BOTH)('days whose hours are no longer kept, on %s (spec 0078, AC-9)', (which) => {
  it.each(['en', 'el'] as const)('%s: a month before the records period is refused in words', (language) => {
    const boxes = open(which, language)
    choose(boxes, '2021-11-01', '2021-11-30')
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT[language])
    expect(takenUp('2021-11-01')).toBe(false)
  })

  it('a range only partly too old is refused too, or its first days would read zero (46.51)', () => {
    choose(open(which), '2021-12-16', '2021-12-31')
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT.en)
    expect(takenUp('2021-12-16')).toBe(false)
  })

  it('the first whole day still kept is accepted', () => {
    choose(open(which), '2021-12-17', '2021-12-31')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(takenUp('2021-12-17')).toBe(true)
  })

  it('the first kept day is the one the server says, not one counted back from today', () => {
    // A period raised from 1 year to 10 brings nothing back, so the server still says 2025.
    mockAnswer = answer({ keptFrom: '2025-12-17' })
    const boxes = open(which)
    expect(boxes[0]).toHaveAttribute('min', '2025-12-17')
    choose(boxes, '2025-12-16', '2025-12-20')
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT.en)
    expect(takenUp('2025-12-16')).toBe(false)
    choose(boxes, '2025-12-17', '2025-12-20')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['an older server, which does not say the day', () => answer()],
    ['an answer that has not come yet', () => ({ ...answer(), data: undefined, currentData: undefined, isLoading: true })],
  ])('%s: the page refuses nothing of its own', (_name, given) => {
    mockAnswer = given()
    choose(open(which), '2015-03-01', '2015-03-10')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(takenUp('2015-03-01')).toBe(true)
  })

  it('after a refusal the form still knows the day, from the last good answer', () => {
    mockAnswer = { ...refused, data: answer({ keptFrom: '2021-12-17' }).data }
    choose(open(which), '2021-11-01', '2021-11-30')
    expect(takenUp('2021-11-01')).toBe(false)
  })

  it.each(['en', 'el'] as const)('%s: the server\'s own refusal shows its sentence, and no zero hours', (language) => {
    mockAnswer = refused
    open(which, language)
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT[language])
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('a link to days whose hours are no longer kept (spec 0078, AC-9)', () => {
  it.each(['en', 'el'] as const)('%s: shows the server\'s refusal, not an empty table or zeros', (language) => {
    mockQuery = { from: '2021-11-01', to: '2021-11-30' }
    mockAnswer = refused
    open('the co-op page', language)
    expect(mockAsked).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2021-11-01', to: '2021-11-30' }))
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT[language])
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe("the card's line about where the hours begin (decision 46.55)", () => {
  // The cutoff is a moment inside the 16th, so the 16th itself is not whole and the form refuses it.
  it.each([
    ['en' as const, 'Time worked is kept from Fri, 17 Dec 2021.'],
    ['el' as const, 'Ο χρόνος εργασίας κρατιέται από Παρ 17 Δεκ 2021.'],
  ])('%s: once older records were deleted it names the first day the form takes', (language, sentence) => {
    mockAnswer = answer({ recordedFrom: '2021-12-16T10:00:00Z', keptFrom: '2021-12-17' })
    open("a rider's card", language)
    expect(screen.getByText(sentence)).toBeInTheDocument()
  })

  it('a co-op younger than its period still reads when recording began', () => {
    mockAnswer = answer({ recordedFrom: '2026-11-18T10:00:00Z', keptFrom: '2021-12-17' })
    open("a rider's card")
    expect(screen.getByText('Time worked is recorded from Wed, 18 Nov 2026.')).toBeInTheDocument()
  })
})
