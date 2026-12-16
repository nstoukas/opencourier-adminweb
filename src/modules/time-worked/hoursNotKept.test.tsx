// Spec 0078 (AC-9, decision 46.51): work records are deleted after the co-op's years, so the hours of older days would
// read zero, which is a lie. Both Time worked screens refuse a range that starts before the first whole day still kept,
// in words, and ask the server nothing; and when the server refuses, its sentence shows in the reader's language.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { CourierTimeWorkedCard } from './CourierTimeWorkedCard'
import { TimeWorkedPage } from './TimeWorkedPage'

let mockConfig: { recordsRetentionYears?: number } | undefined
jest.mock('../../api/configApi', () => ({ useGetInstanceConfigQuery: () => ({ data: mockConfig }) }))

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

beforeEach(() => {
  jest.clearAllMocks()
  // Noon in Athens on 16 December 2026: five years back is noon on 16 December 2021, so the 17th is the first whole day.
  jest.useFakeTimers({ now: new Date('2026-12-16T10:00:00Z') })
  mockConfig = { recordsRetentionYears: 5 }
  mockQuery = {}
  mockAnswer = { currentData: undefined, isLoading: false, isFetching: false, isError: false }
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

  it('follows the co-op\'s setting, not a fixed five years', () => {
    mockConfig = { recordsRetentionYears: 1 }
    const boxes = open(which)
    choose(boxes, '2025-12-16', '2025-12-20')
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT.en)
    choose(boxes, '2025-12-17', '2025-12-20')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('today is the day in Greece, not in UTC', () => {
    // 00:30 on the 17th in Athens, still the 16th in UTC.
    jest.setSystemTime(new Date('2026-12-16T22:30:00Z'))
    const boxes = open(which)
    choose(boxes, '2021-12-17', '2021-12-31')
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT.en)
    choose(boxes, '2021-12-18', '2021-12-31')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['an older server, with no such setting', {}],
    ['settings that have not loaded', undefined],
  ])('%s: the page refuses nothing of its own', (_name, config) => {
    mockConfig = config
    choose(open(which), '2015-03-01', '2015-03-10')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(takenUp('2015-03-01')).toBe(true)
  })

  it.each(['en', 'el'] as const)('%s: the server\'s own refusal shows its sentence, and no zero hours', (language) => {
    mockAnswer = {
      ...mockAnswer,
      isError: true,
      error: { statusCode: 400, code: 'TIME_WORKED_NOT_KEPT', message: NOT_KEPT.en },
    }
    open(which, language)
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT[language])
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('a link to days whose hours are no longer kept (spec 0078, AC-9)', () => {
  it('says why, and asks for the last four weeks instead of the old days', () => {
    mockQuery = { from: '2021-11-01', to: '2021-11-30' }
    open('the co-op page')
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_KEPT.en)
    expect(mockAsked).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-11-19', to: '2026-12-16' }))
    expect(mockAsked).not.toHaveBeenCalledWith(expect.objectContaining({ from: '2021-11-01' }))
  })
})
