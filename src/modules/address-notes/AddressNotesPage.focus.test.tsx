import React, { useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import AddressNotesPage from '../../pages/address-notes'
import { dropFocusFromDisabled } from '../../test-utils/dropFocusFromDisabled'
import type { AddressNoteAdminDto } from '../../backend-admin-sdk'

// Row 392: where the keyboard is after a note is deleted or its flags dismissed. The real page and the real rows; only
// the four API hooks are faked. A list changes when the test says the next read has arrived (`nextRead`).
let mockFlagged: AddressNoteAdminDto[] = []
let mockFound: AddressNoteAdminDto[] = []
// Each send waits until the test answers it.
let mockAnswer: { saved: () => void; refused: () => void }

// A mutation hook as RTK Query's: isLoading is true while the answer is awaited, which disables the row's buttons.
function mockUseSend() {
  const [isLoading, setLoading] = useState(false)
  const send = () => ({
    unwrap: () => {
      setLoading(true)
      return new Promise<void>((resolve, reject) => {
        mockAnswer = { saved: () => resolve(), refused: () => reject(new Error('no')) }
      }).finally(() => setLoading(false))
    },
  })
  return [send, { isLoading }]
}

jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock('../../api/addressNoteApi', () => ({
  useGetFlaggedAddressNotesQuery: () => require('../../test-utils/listQuery').listQuery({ currentData: mockFlagged }),
  useSearchAddressNotesQuery: (_arg: unknown, options: { skip: boolean }) =>
    require('../../test-utils/listQuery').listQuery({
      currentData: options.skip ? undefined : { data: mockFound, total: mockFound.length },
    }),
  useDeleteAddressNoteMutation: () => mockUseSend(),
  useDismissAddressNoteFlagsMutation: () => mockUseSend(),
}))

const note = (overrides: Partial<AddressNoteAdminDto> = {}): AddressNoteAdminDto => ({
  id: 'n-1',
  note: 'Gate requires code 5678',
  latitude: 39.364,
  longitude: 22.948,
  address: 'Iasonos 40',
  actor: 'COURIER',
  authorCourierId: 'c-1',
  authorName: 'Kostas',
  upvotes: 3,
  flags: [{ id: 'f-1', reason: 'Code expired', createdAt: '2026-11-20T10:00:00Z' }],
  createdAt: '2026-11-10T10:00:00Z',
  updatedAt: '2026-11-10T10:00:00Z',
  lastConfirmedAt: '2026-11-18T10:00:00Z',
  ...overrides,
})

beforeEach(() => {
  mockFlagged = []
  mockFound = []
})

const flaggedHeading = () => screen.getByRole('heading', { level: 2, name: 'Flagged by riders' })
const findHeading = () => flaggedHeading().closest('section')!.nextElementSibling!.querySelector('h2') as HTMLElement
const theRow = () => within(screen.getByTestId('address-note-row'))
const press = (name: RegExp) => {
  const button = theRow().getByRole('button', { name })
  button.focus()
  fireEvent.click(button)
  return button
}

function open(where: 'flagged' | 'search') {
  if (where === 'flagged') mockFlagged = [note()]
  else mockFound = [note()]
  const view = render(<AddressNotesPage />)
  if (where === 'search') {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Iasonos' } })
    fireEvent.submit(screen.getByRole('textbox').closest('form') as HTMLFormElement)
  }
  // What the server's next answer draws.
  const nextRead = (change: () => void) => {
    change()
    view.rerender(<AddressNotesPage />)
  }
  return { nextRead }
}

// The server answers, and everything waiting on it runs.
const answer = (how: 'saved' | 'refused') =>
  act(async () => {
    mockAnswer[how]()
    await Promise.resolve()
  })

// Presses the button that asks, then the one that confirms, and loses the focus as Chrome does while it is sent.
function ask(first: RegExp, confirm: RegExp) {
  press(first)
  press(confirm)
  dropFocusFromDisabled()
}

const DELETE = [/^delete$/i, /^(confirm|yes|delete)/i] as const
const DISMISS = [/^dismiss flag/i, /^(dismiss|yes|confirm)/i] as const

describe.each([
  ['flagged', flaggedHeading],
  ['search', findHeading],
] as const)('deleting a note in the %s list', (where, heading) => {
  it("moves the focus to that list's heading, also once the row has gone and the list is empty", async () => {
    const { nextRead } = open(where)
    ask(...DELETE)
    await answer('saved')
    expect(document.activeElement).toBe(heading())

    nextRead(() => {
      mockFlagged = []
      mockFound = []
    })
    expect(screen.queryByTestId('address-note-row')).toBeNull()
    expect(document.activeElement).toBe(heading())
  })

  // A scroll would pull the page away from where the admin was reading.
  it('moves the focus without scrolling', async () => {
    open(where)
    const focus = jest.spyOn(heading(), 'focus')
    ask(...DELETE)
    await answer('saved')
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]])
  })

  it('a refused delete puts it back on Delete, not on a heading', async () => {
    open(where)
    ask(...DELETE)
    await answer('refused')
    expect(document.activeElement).toBe(theRow().getByRole('button', { name: DELETE[0] }))
  })
})

describe('dismissing flags', () => {
  it('in the flagged list: the "Flagged by riders" heading, before and after the row has gone', async () => {
    const { nextRead } = open('flagged')
    ask(...DISMISS)
    await answer('saved')
    expect(document.activeElement).toBe(flaggedHeading())

    nextRead(() => (mockFlagged = []))
    expect(document.activeElement).toBe(flaggedHeading())
  })

  it('in the flagged list: without scrolling', async () => {
    open('flagged')
    const focus = jest.spyOn(flaggedHeading(), 'focus')
    ask(...DISMISS)
    await answer('saved')
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]])
  })

  it("in the search results: the note stays, and its Delete has the focus before and after Dismiss leaves", async () => {
    const { nextRead } = open('search')
    ask(...DISMISS)
    await answer('saved')
    const remove = () => theRow().getByRole('button', { name: DELETE[0] })
    expect(document.activeElement).toBe(remove())

    nextRead(() => (mockFound = [note({ flags: [] })]))
    expect(theRow().queryByRole('button', { name: DISMISS[0] })).toBeNull()
    expect(document.activeElement).toBe(remove())
  })

  it.each(['flagged', 'search'] as const)('a refused dismiss in the %s list puts it back on Dismiss flags', async (where) => {
    open(where)
    ask(...DISMISS)
    await answer('refused')
    expect(document.activeElement).toBe(theRow().getByRole('button', { name: DISMISS[0] }))
  })
})
