import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import { prepareAdminSdk } from '../../api'
import { ApiError } from '@/backend-admin-sdk'
import type { ShiftOfflineEventAdminDto } from '@/backend-admin-sdk'
import { ShiftOfflineEventsCard } from './ShiftOfflineEventsCard'

// The card runs on the real store and the real RTK slice; only the SDK under it is replaced, so a
// refusal reaches the card the way a real 409 does.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

const item = (overrides: Partial<ShiftOfflineEventAdminDto> = {}): ShiftOfflineEventAdminDto => ({
  id: 'event-1',
  courierId: 'rider-1',
  courierName: 'Maria Papadopoulou',
  offlineAt: '2026-11-20T19:10:00.000Z',
  offlineTime: '21:10',
  shiftDate: '2026-11-20',
  shiftText: 'Fri 20 Nov, 20:00 to 24:00',
  cause: 'RIDER',
  causeText: 'The rider switched to Offline',
  followedUpAt: null,
  followedUpByEmail: null,
  ...overrides,
})

// Spec 0049 (row 79; AC-6, cross check 2 and 3): "Offline during a booked shift" on the Shift slots page.
describe('ShiftOfflineEventsCard (spec 0049, AC-6)', () => {
  const sdk = { list: jest.fn(), followUp: jest.fn() }

  function renderCard() {
    const store = makeStore()
    return render(
      <Provider store={store}>
        <ShiftOfflineEventsCard />
      </Provider>
    )
  }

  function renderCardIn(language: 'el' | 'en') {
    const store = makeStore()
    const i18n = createI18n(language)
    return render(
      <Provider store={store}>
        <I18nextProvider i18n={i18n}>
          <ShiftOfflineEventsCard />
        </I18nextProvider>
      </Provider>
    )
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ shiftOfflineEvents: () => sdk })
    sdk.list.mockResolvedValue([])
    sdk.followUp.mockResolvedValue(undefined)
  })

  it('is titled "Offline during a booked shift" and says it changes nothing for the rider', async () => {
    renderCard()
    expect(screen.getByText('Offline during a booked shift')).toBeInTheDocument()
    expect(screen.getByText(/nothing here changes their offers or pay/)).toBeInTheDocument()
    expect(screen.getByText(/the rider sees the same record/)).toBeInTheDocument()
    await screen.findByText('Nothing to follow up.')
  })

  describe('states', () => {
    it('says it is loading until the list answers', async () => {
      let answer: (rows: ShiftOfflineEventAdminDto[]) => void = () => undefined
      sdk.list.mockReturnValue(new Promise((resolve) => (answer = resolve)))
      renderCard()
      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByText('Nothing to follow up.')).toBeNull()
      answer([])
      await screen.findByText('Nothing to follow up.')
      expect(screen.queryByText('Loading…')).toBeNull()
    })

    it('an empty list says "Nothing to follow up." and shows no item and no button', async () => {
      renderCard()
      await screen.findByText('Nothing to follow up.')
      expect(screen.queryByRole('listitem')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
    })

    it('a list that cannot load says so in words, never "Nothing to follow up."', async () => {
      sdk.list.mockRejectedValue(new ApiError('INTERNAL_SERVER_ERROR' as never, 'boom', 500))
      renderCard()
      await screen.findByText('Could not load this list.')
      expect(screen.queryByText('Nothing to follow up.')).toBeNull()
      // Spec 0103 (AC-5): the one button is Try again.
      expect(screen.getAllByRole('button')).toHaveLength(1)
      expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    })
  })

  describe('the items', () => {
    it('shows each item with the rider, the shift, the time and the cause, in the order the backend sent', async () => {
      sdk.list.mockResolvedValue([
        item({ id: 'event-2', courierName: 'Nikos Georgiou', offlineTime: '22:05', cause: 'CUT_OFF', causeText: "A password change ended the rider's sessions" }),
        item(),
      ])
      renderCard()
      const rows = await screen.findAllByRole('listitem')
      expect(rows).toHaveLength(2)
      expect(within(rows[0] as HTMLElement).getByText('Nikos Georgiou')).toBeInTheDocument()
      expect(rows[0]).toHaveTextContent('Shift Fri 20 Nov, 20:00 to 24:00')
      expect(rows[0]).toHaveTextContent('Offline at 22:05')
      expect(rows[0]).toHaveTextContent("A password change ended the rider's sessions")
      expect(within(rows[1] as HTMLElement).getByText('Maria Papadopoulou')).toBeInTheDocument()
      expect(rows[1]).toHaveTextContent('Offline at 21:10')
      expect(rows[1]).toHaveTextContent('The rider switched to Offline')
    })

    it('an open item has a Followed up button named for its rider and time', async () => {
      sdk.list.mockResolvedValue([item()])
      renderCard()
      const button = await screen.findByRole('button', { name: /Mark followed up: Maria Papadopoulou, Offline at 21:10/ })
      expect(button).toHaveTextContent('Followed up')
      expect(button).toBeEnabled()
    })

    it('an item with no recorded time still reads', async () => {
      sdk.list.mockResolvedValue([item({ offlineAt: null, offlineTime: null })])
      renderCard()
      const row = await screen.findByRole('listitem')
      expect(row).toHaveTextContent('Offline at an unknown time')
    })

    it('words the booked shift from shiftStartsAt and shiftEndsAt in the reader language on Athens time (row 124)', async () => {
      sdk.list.mockResolvedValue([
        item({
          shiftStartsAt: '2026-11-20T18:00:00.000Z',
          shiftEndsAt: '2026-11-20T22:00:00.000Z',
          shiftDate: '2026-11-20',
          shiftText: 'Fri 20 Nov, 20:00 to 24:00',
        }),
      ])
      renderCard()
      const row = await screen.findByRole('listitem')
      expect(row).toHaveTextContent('Shift Fri 20/11, 20:00 to 24:00')
      expect(row).not.toHaveTextContent('Fri 20 Nov')
    })

    it('words the booked shift in Greek when viewing in Greek (row 124)', async () => {
      sdk.list.mockResolvedValue([
        item({
          shiftStartsAt: '2026-11-20T18:00:00.000Z',
          shiftEndsAt: '2026-11-20T21:59:00.000Z',
          shiftDate: '2026-11-20',
          shiftText: 'Fri 20 Nov, 20:00 to 23:59',
        }),
      ])
      renderCardIn('el')
      const row = await screen.findByRole('listitem')
      expect(row).toHaveTextContent('Βάρδια Παρ 20/11, 20:00 έως 23:59')
    })

    // Cross check 2: an admin caused item arrives already followed up by that admin.
    it('a followed up item says who followed it up and has no button', async () => {
      sdk.list.mockResolvedValue([
        item({
          cause: 'ADMIN',
          causeText: 'An admin set the rider Offline',
          followedUpAt: '2026-11-20T19:41:00.000Z',
          followedUpByEmail: 'rep@coop.example',
        }),
      ])
      renderCard()
      const row = await screen.findByRole('listitem')
      expect(row).toHaveTextContent('Followed up by rep@coop.example')
      expect(row).toHaveTextContent('An admin set the rider Offline')
      expect(within(row).queryByRole('button')).toBeNull()
    })

    it('a followed up item with no admin recorded still says Followed up', async () => {
      sdk.list.mockResolvedValue([item({ followedUpAt: '2026-11-20T19:41:00.000Z', followedUpByEmail: null })])
      renderCard()
      const row = await screen.findByRole('listitem')
      expect(row).toHaveTextContent(/Followed up$/)
      expect(within(row).queryByRole('button')).toBeNull()
    })

    // AC-6, value 5: "The list never groups, counts or sorts by rider, and no screen anywhere shows a per
    // rider total of these events."
    it('two items of the same rider stay two rows, with no count, total or badge anywhere on the card', async () => {
      sdk.list.mockResolvedValue([
        item({ id: 'event-3', offlineTime: '22:40' }),
        item({ id: 'event-2', offlineTime: '21:55' }),
        item({ id: 'event-1', offlineTime: '21:10' }),
      ])
      const { container } = renderCard()
      const rows = await screen.findAllByRole('listitem')
      expect(rows).toHaveLength(3)
      expect(screen.getAllByText('Maria Papadopoulou')).toHaveLength(3)
      // Every digit on the card belongs to a time or the shift text; nothing says "3".
      const text = (container.textContent ?? '')
        .replace(/Fri 20 Nov, 20:00 to 24:00/g, '')
        .replace(/\d{2}:\d{2}/g, '')
      expect(text).not.toMatch(/\d/)
      expect(text).not.toMatch(/\b(times|total|count|in all|this (week|month))\b/i)
    })

    it('offers no search, filter or sort control', async () => {
      sdk.list.mockResolvedValue([item()])
      renderCard()
      await screen.findByRole('listitem')
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryByRole('searchbox')).toBeNull()
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.queryByRole('columnheader')).toBeNull()
      expect(screen.getAllByRole('button')).toHaveLength(1)
    })
  })

  describe('Followed up', () => {
    it('calls the follow up for that item only, then reads the list again', async () => {
      sdk.list.mockResolvedValueOnce([item({ id: 'event-2', courierName: 'Nikos Georgiou' }), item()])
      sdk.list.mockResolvedValue([
        item({ id: 'event-2', courierName: 'Nikos Georgiou' }),
        item({ followedUpAt: '2026-11-21T08:00:00.000Z', followedUpByEmail: 'rep@coop.example' }),
      ])
      renderCard()
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up: Maria Papadopoulou/ }))

      await waitFor(() => expect(sdk.followUp).toHaveBeenCalledTimes(1))
      expect(sdk.followUp).toHaveBeenCalledWith('event-1')
      await screen.findByText('Followed up by rep@coop.example')
      expect(sdk.list).toHaveBeenCalledTimes(2)
      expect(screen.queryByRole('alert')).toBeNull()
      // The other item is still open.
      expect(screen.getByRole('button', { name: /Mark followed up: Nikos Georgiou/ })).toBeInTheDocument()
    })

    it('while one is saving, every Followed up button is disabled and that one says Saving…', async () => {
      let finish: () => void = () => undefined
      sdk.followUp.mockReturnValue(new Promise<void>((resolve) => (finish = () => resolve())))
      sdk.list.mockResolvedValue([item({ id: 'event-2', courierName: 'Nikos Georgiou' }), item()])
      renderCard()
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up: Maria Papadopoulou/ }))

      const saving = await screen.findByText('Saving…')
      expect(saving.closest('button')).toBeDisabled()
      expect(screen.getByRole('button', { name: /Mark followed up: Nikos Georgiou/ })).toBeDisabled()
      finish()
      await waitFor(() => expect(screen.queryByText('Saving…')).toBeNull())
    })

    it('a 409 says another admin did it first, and the list is read again', async () => {
      sdk.followUp.mockRejectedValue(new ApiError('CONFLICT' as never, 'This item was already followed up.', 409))
      sdk.list.mockResolvedValueOnce([item()])
      sdk.list.mockResolvedValue([item({ followedUpAt: '2026-11-21T08:00:00.000Z', followedUpByEmail: 'other@coop.example' })])
      renderCard()
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up/ }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Another admin followed this up first. The list is up to date now.')
      await screen.findByText('Followed up by other@coop.example')
      expect(sdk.list).toHaveBeenCalledTimes(2)
    })

    it('any other failure says it could not be saved, and the button is there to try again', async () => {
      sdk.followUp.mockRejectedValue(new ApiError('INTERNAL_SERVER_ERROR' as never, 'boom', 500))
      sdk.list.mockResolvedValue([item()])
      renderCard()
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up/ }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Could not save the follow up. Try again.')
      expect(alert).not.toHaveTextContent('Another admin')
      await waitFor(() => expect(screen.getByRole('button', { name: /Mark followed up/ })).toBeEnabled())
    })

    it('a new try clears the last problem', async () => {
      sdk.followUp.mockRejectedValueOnce(new ApiError('INTERNAL_SERVER_ERROR' as never, 'boom', 500))
      sdk.followUp.mockResolvedValue(undefined)
      sdk.list.mockResolvedValue([item()])
      renderCard()
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up/ }))
      await screen.findByRole('alert')
      await waitFor(() => expect(screen.getByRole('button', { name: /Mark followed up/ })).toBeEnabled())

      fireEvent.click(screen.getByRole('button', { name: /Mark followed up/ }))
      await waitFor(() => expect(sdk.followUp).toHaveBeenCalledTimes(2))
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    })
  })

  // Spec 0103 (row 342): AC-8, AC-9 and AC-25 on this list.
  describe('spec 0103', () => {
    const boom = () => new ApiError('INTERNAL_SERVER_ERROR' as never, 'boom', 500)

    it.each([
      [
        'en' as const,
        'A rider who stayed Offline past the break limit during their booked shift. Check in with them in person; nothing here changes their offers or pay, and the rider sees the same record.',
      ],
      [
        'el' as const,
        'Διανομέας που έμεινε Εκτός σύνδεσης πέρα από το όριο διαλείμματος στη βάρδια που είχε κλείσει. Μιλήστε μαζί του προσωπικά· τίποτα εδώ δεν αλλάζει τις προτάσεις ή την αμοιβή του, και ο διανομέας βλέπει την ίδια καταγραφή.',
      ],
    ])('AC-8: keeps the whole description, with its promise about offers and pay (%s)', (language, words) => {
      renderCardIn(language)
      expect(screen.getByText(words)).toBeInTheDocument()
    })

    it.each([
      ['RIDER', 'The rider switched to Offline', 'Ο διανομέας πέρασε σε Εκτός σύνδεσης'],
      ['ADMIN', 'An admin set the rider Offline', 'Διαχειριστής έβαλε τον διανομέα Εκτός σύνδεσης'],
      ['CUT_OFF', "A password change ended the rider's sessions", 'Μια αλλαγή κωδικού έκλεισε τις συνδέσεις του διανομέα'],
      ['LAST_CALL_ACCEPTED', 'Offline after a Last Call job', 'Εκτός σύνδεσης μετά από «Τελευταία παραγγελία»'],
      ['SYSTEM_START', 'Set Offline by the system', 'Εκτός σύνδεσης από το σύστημα'],
      ['DEACTIVATED', "An admin deactivated the rider's account", 'Διαχειριστής απενεργοποίησε τον λογαριασμό του διανομέα'],
    ])('AC-8: words the cause %s in both languages', async (cause, english, greek) => {
      sdk.list.mockResolvedValue([item({ cause: cause as never, causeText: 'server words' })])
      const first = renderCardIn('en')
      expect(await screen.findByRole('listitem')).toHaveTextContent(english)
      first.unmount()
      renderCardIn('el')
      expect(await screen.findByRole('listitem')).toHaveTextContent(greek)
    })

    it('AC-8: a failed refresh keeps the rows, says so, and Try again reads the list again without dropping the keyboard', async () => {
      sdk.list.mockResolvedValueOnce([item({ id: 'event-2', courierName: 'Nikos Georgiou' }), item()])
      sdk.list.mockRejectedValue(boom())
      renderCard()
      // The follow up makes the list be read again, and that read fails.
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up: Maria/ }))

      const again = await screen.findByRole('button', { name: 'Try again' })
      expect(screen.getByText(/Could not refresh/)).toBeInTheDocument()
      expect(screen.getAllByRole('listitem')).toHaveLength(2)
      expect(screen.getByText('Nikos Georgiou')).toBeInTheDocument()
      expect(screen.queryByText('Nothing to follow up.')).toBeNull()

      again.focus()
      fireEvent.click(again)
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Offline during a booked shift' }))
      await waitFor(() => expect(sdk.list).toHaveBeenCalledTimes(3))
    })

    it.each([
      ['after Mark as talked to', () => Promise.resolve(undefined)],
      ['when another admin was first', () => Promise.reject(new ApiError('CONFLICT' as never, 'taken', 409))],
    ])('AC-9: %s the button goes away and the keyboard is on that row', async (_when, outcome) => {
      const open = [item({ id: 'event-2', courierName: 'Nikos Georgiou' }), item()]
      sdk.list.mockResolvedValueOnce(open)
      sdk.list.mockResolvedValue([
        open[0],
        item({ followedUpAt: '2026-11-21T08:00:00.000Z', followedUpByEmail: 'other@coop.example' }),
      ])
      sdk.followUp.mockImplementation(outcome)
      renderCard()
      const button = await screen.findByRole('button', { name: /Mark followed up: Maria/ })
      const row = button.closest('li') as HTMLElement
      button.focus()
      fireEvent.click(button)

      await waitFor(() => expect(screen.queryByRole('button', { name: /Mark followed up: Maria/ })).toBeNull())
      expect(row.isConnected).toBe(true)
      expect(row).toHaveTextContent('Maria Papadopoulou')
      expect(document.activeElement).toBe(row)
    })

    it('AC-9: the refusal stands above the list', async () => {
      sdk.followUp.mockRejectedValue(new ApiError('CONFLICT' as never, 'taken', 409))
      sdk.list.mockResolvedValue([item()])
      renderCard()
      fireEvent.click(await screen.findByRole('button', { name: /Mark followed up/ }))
      const alert = await screen.findByRole('alert')
      expect(alert.compareDocumentPosition(screen.getByRole('list')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })
})
