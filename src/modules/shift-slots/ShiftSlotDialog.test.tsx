import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import type { ComingShiftsAdminDto, ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { ShiftSlotDialog } from './ShiftSlotDialog'

const mockCreateSlot = jest.fn()
const mockUpdateSlot = jest.fn()
const mockUseCreate = jest.fn()
const mockUseUpdate = jest.fn()

jest.mock('../../api/shiftSlotApi', () => {
  const actual = jest.requireActual('../../api/shiftSlotApi')
  return {
    // The real 409 test and refresh action, so a test sees exactly what the dialog dispatches.
    isShiftSlotConflict: actual.isShiftSlotConflict,
    refreshShiftSlots: actual.refreshShiftSlots,
    useCreateShiftSlotMutation: () => mockUseCreate(),
    useUpdateShiftSlotMutation: () => mockUseUpdate(),
  }
})

// The dialog dispatches (a 409 reads the slots again), so it renders inside a real store.
let store: ReturnType<typeof makeStore>
let dispatchSpy: jest.SpyInstance
function StoreWrapper({ children }: { children: React.ReactNode }) {
  return <Provider store={store}>{children}</Provider>
}
const renderWithStore = (ui: React.ReactElement) => render(ui, { wrapper: StoreWrapper })
const refreshDispatched = () =>
  dispatchSpy.mock.calls.some(
    ([action]) => action?.type === 'api/invalidateTags' && JSON.stringify(action.payload) === JSON.stringify(['ShiftSlots'])
  )

const START_SENTENCE = 'Type the start as HH:mm on the 24 hour clock, for example 19:00.'
const END_SENTENCE = 'Type the end as HH:mm on the 24 hour clock, for example 23:00, or 24:00 for midnight.'
const ORDER_SENTENCE = 'The end must be after the start, on the same day. Two slots can cover a late night.'
const CAP_SENTENCE = 'The rider cap must be a whole number from 1 to 50.'

const fridaySlot: ShiftSlotAdminDto = {
  id: 'slot-fri',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 6,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  removedAt: null,
}

const resolved = (value: unknown = {}) => ({ unwrap: () => Promise.resolve(value) })
const rejected = (error: unknown) => ({ unwrap: () => Promise.reject(error) })

const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) => fireEvent.change(box(id), { target: { value } })
const problem = (id: string) => document.getElementById(`${id}-problem`)?.textContent ?? null

// Spec 0026 (row 77, AC-6 and the precisions): the one dialog for Add and Edit.
describe('ShiftSlotDialog (spec 0026, AC-6)', () => {
  const onOpenChange = jest.fn()
  const returnFocusTo = { current: document.createElement('button') }

  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
    dispatchSpy = jest.spyOn(store, 'dispatch')
    mockUseCreate.mockReturnValue([mockCreateSlot, { isLoading: false }])
    mockUseUpdate.mockReturnValue([mockUpdateSlot, { isLoading: false }])
    mockCreateSlot.mockReturnValue(resolved(fridaySlot))
    mockUpdateSlot.mockReturnValue(resolved(fridaySlot))
  })

  const renderAdd = () =>
    renderWithStore(<ShiftSlotDialog open slot={null} onOpenChange={onOpenChange} returnFocusTo={returnFocusTo} />)
  const renderEdit = (slot: ShiftSlotAdminDto = fridaySlot) =>
    renderWithStore(<ShiftSlotDialog open slot={slot} onOpenChange={onOpenChange} returnFocusTo={returnFocusTo} />)

  describe('fields', () => {
    it('shows Day, Start, End, Rider cap and the minimum in that order, each label bound to its box', () => {
      renderAdd()
      const dialog = screen.getByRole('dialog')
      const labels = Array.from(dialog.querySelectorAll('label')).map((label) => label.textContent)
      expect(labels).toEqual(['Day', 'Start', 'End', 'Rider cap', 'Minimum riders (optional)'])

      expect(within(dialog).getByLabelText('Day').tagName).toBe('SELECT')
      expect(within(dialog).getByLabelText('Start')).toBe(box('shift-slot-start'))
      expect(within(dialog).getByLabelText('End')).toBe(box('shift-slot-end'))
      expect(within(dialog).getByLabelText('Rider cap')).toBe(box('shift-slot-cap'))
    })

    it('offers the seven days Monday first, with ISO values 1 to 7', () => {
      renderAdd()
      const options = Array.from((screen.getByLabelText('Day') as HTMLSelectElement).options)
      expect(options.map((o) => [o.value, o.textContent])).toEqual([
        ['1', 'Monday'],
        ['2', 'Tuesday'],
        ['3', 'Wednesday'],
        ['4', 'Thursday'],
        ['5', 'Friday'],
        ['6', 'Saturday'],
        ['7', 'Sunday'],
      ])
    })

    it('Add is titled "Add slot" and starts empty', () => {
      renderAdd()
      expect(screen.getByRole('heading', { name: 'Add slot' })).toBeInTheDocument()
      expect(box('shift-slot-start').value).toBe('')
      expect(box('shift-slot-end').value).toBe('')
      expect(box('shift-slot-cap').value).toBe('')
      expect(screen.getByRole('button', { name: 'Add slot' })).toBeInTheDocument()
    })
  })

  describe('client refusals (nothing is sent)', () => {
    const fillAndSave = (fields: { day?: string; start?: string; end?: string; cap?: string }) => {
      renderAdd()
      if (fields.day) fireEvent.change(screen.getByLabelText('Day'), { target: { value: fields.day } })
      type('shift-slot-start', fields.start ?? '19:00')
      type('shift-slot-end', fields.end ?? '23:00')
      type('shift-slot-cap', fields.cap ?? '6')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
    }

    it.each([
      ['an empty start', { start: '' }, 'shift-slot-start', START_SENTENCE],
      ['a start of 7:00 (one digit hour)', { start: '7:00' }, 'shift-slot-start', START_SENTENCE],
      ['a start of 24:00 (midnight is an end only)', { start: '24:00', end: '24:00' }, 'shift-slot-start', START_SENTENCE],
      ['a start of 19:60', { start: '19:60' }, 'shift-slot-start', START_SENTENCE],
      ['a start typed as text', { start: 'seven' }, 'shift-slot-start', START_SENTENCE],
      ['an empty end', { end: '' }, 'shift-slot-end', END_SENTENCE],
      ['an end of 24:01', { end: '24:01' }, 'shift-slot-end', END_SENTENCE],
      ['an end of 7:00', { end: '7:00' }, 'shift-slot-end', END_SENTENCE],
      ['an end equal to the start', { start: '19:00', end: '19:00' }, 'shift-slot-end', ORDER_SENTENCE],
      ['an end before the start (crossing midnight)', { start: '22:00', end: '02:00' }, 'shift-slot-end', ORDER_SENTENCE],
      ['an empty cap', { cap: '' }, 'shift-slot-cap', CAP_SENTENCE],
      ['a cap of 0', { cap: '0' }, 'shift-slot-cap', CAP_SENTENCE],
      ['a cap of 51', { cap: '51' }, 'shift-slot-cap', CAP_SENTENCE],
      ['a fractional cap', { cap: '2.5' }, 'shift-slot-cap', CAP_SENTENCE],
      ['a cap typed as text', { cap: 'six' }, 'shift-slot-cap', CAP_SENTENCE],
    ])('refuses %s with its sentence', (_label, fields, id, sentence) => {
      fillAndSave(fields)
      // Spec 0103 (AC-6): said under the box it is about, and the box is marked.
      expect(problem(id)).toBe(sentence)
      expect(box(id)).toHaveAttribute('aria-invalid', 'true')
      expect(box(id)).toHaveAttribute('aria-describedby', `${id}-problem`)
      expect(document.activeElement).toBe(box(id))
      expect(mockCreateSlot).not.toHaveBeenCalled()
      expect(mockUpdateSlot).not.toHaveBeenCalled()
      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })

  // Spec 0103 (row 342, AC-6).
  describe('what is wrong, under its box', () => {
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
    const ids = ['shift-slot-start', 'shift-slot-end', 'shift-slot-cap']
    const said = () => ids.map(problem)
    const marked = () => ids.map((id) => box(id).getAttribute('aria-invalid'))

    it('says everything at once on Save, under each box, and the first takes the focus', () => {
      renderAdd()
      expect(said()).toEqual([null, null, null])
      expect(marked()).toEqual(['false', 'false', 'false'])
      save()
      expect(said()).toEqual([START_SENTENCE, END_SENTENCE, CAP_SENTENCE])
      expect(marked()).toEqual(['true', 'true', 'true'])
      expect(document.activeElement).toBe(box('shift-slot-start'))
      for (const id of ids) {
        // Under its own box: in the same field.
        expect(document.getElementById(`${id}-problem`)?.parentElement).toContainElement(box(id))
      }
    })

    it('says nothing before Save, while typing', () => {
      renderAdd()
      type('shift-slot-start', 'x')
      type('shift-slot-cap', '0')
      expect(said()).toEqual([null, null, null])
    })

    it('typing in a box takes its message away, and only its', () => {
      renderAdd()
      save()
      type('shift-slot-start', '1')
      expect(said()).toEqual([null, END_SENTENCE, CAP_SENTENCE])
      expect(box('shift-slot-start')).toHaveAttribute('aria-invalid', 'false')
      expect(box('shift-slot-start')).not.toHaveAttribute('aria-describedby')
      type('shift-slot-cap', '1')
      expect(said()).toEqual([null, END_SENTENCE, null])
      type('shift-slot-end', '1')
      expect(said()).toEqual([null, null, null])
    })

    it.each(['shift-slot-start', 'shift-slot-end'])('typing in %s takes the message about their order away', (id) => {
      renderAdd()
      type('shift-slot-start', '22:00')
      type('shift-slot-end', '02:00')
      type('shift-slot-cap', '6')
      save()
      expect(problem('shift-slot-end')).toBe(ORDER_SENTENCE)
      type(id, '01:00')
      expect(problem('shift-slot-end')).toBeNull()
      expect(box('shift-slot-end')).toHaveAttribute('aria-invalid', 'false')
    })

    it('typing the start leaves a message that is only about the end', () => {
      renderAdd()
      type('shift-slot-start', '19:00')
      save()
      type('shift-slot-start', '18:00')
      expect(problem('shift-slot-end')).toBe(END_SENTENCE)
    })

    it('the focus goes to the first wrong box, not the first box', () => {
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '18:00')
      save()
      expect(document.activeElement).toBe(box('shift-slot-end'))
    })

    it('says it in Greek', () => {
      renderWithStore(
        <I18nextProvider i18n={createI18n('el')}>
          <ShiftSlotDialog open slot={null} onOpenChange={onOpenChange} returnFocusTo={returnFocusTo} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Προσθήκη βάρδιας' }))
      expect(said()).toEqual([
        'Γράψτε την έναρξη ως ΩΩ:λλ σε 24ωρη μορφή, για παράδειγμα 19:00.',
        'Γράψτε τη λήξη ως ΩΩ:λλ σε 24ωρη μορφή, για παράδειγμα 23:00, ή 24:00 για τα μεσάνυχτα.',
        'Το όριο διανομέων πρέπει να είναι ακέραιος αριθμός από 1 έως 50.',
      ])
    })

    it('a refusal of the server stands above the buttons, and what was typed stays', async () => {
      mockCreateSlot.mockReturnValue(rejected({ statusCode: 400, message: 'The server says no.' }))
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '6')
      save()
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('The server says no.')
      const cancel = screen.getByRole('button', { name: 'Cancel' })
      expect(alert.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(box('shift-slot-cap').compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect([box('shift-slot-start').value, box('shift-slot-end').value, box('shift-slot-cap').value]).toEqual([
        '19:00', '23:00', '6',
      ])
      expect(said()).toEqual([null, null, null])
    })
  })

  describe('Add', () => {
    it('sends { weekday, startMinute, endMinute, riderCap } as numbers and closes', async () => {
      renderAdd()
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '3' } })
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:30')
      type('shift-slot-cap', ' 6 ')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(mockCreateSlot).toHaveBeenCalledTimes(1)
      expect(mockCreateSlot).toHaveBeenCalledWith({ weekday: 3, startMinute: 1140, endMinute: 1410, riderCap: 6, minRiders: null })
      const sent = mockCreateSlot.mock.calls[0][0]
      for (const key of ['weekday', 'startMinute', 'endMinute', 'riderCap']) {
        expect(typeof sent[key]).toBe('number')
      }
      expect(mockUpdateSlot).not.toHaveBeenCalled()
    })

    it('sends an End of "24:00" as 1440', async () => {
      renderAdd()
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '7' } })
      type('shift-slot-start', '22:00')
      type('shift-slot-end', '24:00')
      type('shift-slot-cap', '2')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))

      await waitFor(() =>
        expect(mockCreateSlot).toHaveBeenCalledWith({ weekday: 7, startMinute: 1320, endMinute: 1440, riderCap: 2, minRiders: null })
      )
    })

    it('sends a slot starting at 00:00 as minute 0', async () => {
      renderAdd()
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '1' } })
      type('shift-slot-start', '00:00')
      type('shift-slot-end', '02:00')
      type('shift-slot-cap', '1')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))

      await waitFor(() =>
        expect(mockCreateSlot).toHaveBeenCalledWith({ weekday: 1, startMinute: 0, endMinute: 120, riderCap: 1, minRiders: null })
      )
    })
  })

  describe('Edit', () => {
    it('is titled "Edit slot" and prefills the slot (24:00 for a midnight end)', () => {
      renderEdit({ ...fridaySlot, startMinute: 1320, endMinute: 1440, riderCap: 3 })
      expect(screen.getByRole('heading', { name: 'Edit slot' })).toBeInTheDocument()
      expect((screen.getByLabelText('Day') as HTMLSelectElement).value).toBe('5')
      expect(box('shift-slot-start').value).toBe('22:00')
      expect(box('shift-slot-end').value).toBe('24:00')
      expect(box('shift-slot-cap').value).toBe('3')
      expect(screen.getByRole('button', { name: 'Save slot' })).toBeInTheDocument()
    })

    it('sends the update for that slot id with the four numbers, and closes', async () => {
      renderEdit()
      type('shift-slot-cap', '8')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(mockUpdateSlot).toHaveBeenCalledWith({
        id: 'slot-fri',
        input: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 8, minRiders: null },
      })
      expect(mockCreateSlot).not.toHaveBeenCalled()
    })

    it('reopening on another slot shows that slot, not the last one typed', () => {
      const { rerender } = renderEdit()
      type('shift-slot-cap', '9')
      rerender(<ShiftSlotDialog open={false} slot={fridaySlot} onOpenChange={onOpenChange} returnFocusTo={returnFocusTo} />)
      rerender(
        <ShiftSlotDialog
          open
          slot={{ ...fridaySlot, id: 'slot-mon', weekday: 1, startMinute: 420, endMinute: 660, riderCap: 4 }}
          onOpenChange={onOpenChange}
          returnFocusTo={returnFocusTo}
        />
      )
      expect((screen.getByLabelText('Day') as HTMLSelectElement).value).toBe('1')
      expect(box('shift-slot-start').value).toBe('07:00')
      expect(box('shift-slot-end').value).toBe('11:00')
      expect(box('shift-slot-cap').value).toBe('4')
    })
  })

  describe('backend errors', () => {
    it('shows the backend sentence and stays open', async () => {
      mockUpdateSlot.mockReturnValue(rejected({ statusCode: 400, message: 'This slot just changed. Look again.' }))
      renderEdit()
      type('shift-slot-cap', '8')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('This slot just changed. Look again.')
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('on a 409 (another admin changed the slot) shows the sentence and reads the slots again', async () => {
      mockUpdateSlot.mockReturnValue(rejected({ statusCode: 409, message: 'This slot just changed. Look again.' }))
      renderEdit()
      type('shift-slot-cap', '8')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('This slot just changed. Look again.')
      expect(refreshDispatched()).toBe(true)
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('on a 409 from Add also reads the slots again', async () => {
      mockCreateSlot.mockReturnValue(rejected({ statusCode: 409, message: 'This slot just changed. Look again.' }))
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '6')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
      await screen.findByRole('alert')
      expect(refreshDispatched()).toBe(true)
    })

    it.each([400, 404, 500])('does not read the slots again for a non-409 error (status %p)', async (statusCode) => {
      mockUpdateSlot.mockReturnValue(rejected({ statusCode, message: 'Something else went wrong.' }))
      renderEdit()
      type('shift-slot-cap', '8')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Something else went wrong.')
      expect(refreshDispatched()).toBe(false)
    })

    it('does not read the slots again and shows caller sentence when error has no statusCode', async () => {
      mockUpdateSlot.mockReturnValue(rejected({ message: 'Something else went wrong.' }))
      renderEdit()
      type('shift-slot-cap', '8')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('The slot could not be saved. Try again in a moment.')
      expect(refreshDispatched()).toBe(false)
    })

    it('does not read the slots again after a successful save (the mutation invalidates by itself)', async () => {
      renderEdit()
      type('shift-slot-cap', '8')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(refreshDispatched()).toBe(false)
    })

    it('shows a validation list from the backend as one sentence', async () => {
      mockCreateSlot.mockReturnValue(rejected({ statusCode: 400, message: 'The rider cap must be a whole number from 1 to 50.' }))
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '6')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(CAP_SENTENCE)
    })

    it('falls back to a plain sentence when the error carries none', async () => {
      mockCreateSlot.mockReturnValue(rejected(new Error('')))
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '6')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('The slot could not be saved. Try again in a moment.')
    })

    it('disables Save and Cancel while saving', () => {
      mockUseCreate.mockReturnValue([mockCreateSlot, { isLoading: true }])
      renderAdd()
      // The spinner joins the button's name while saving.
      expect(screen.getByRole('button', { name: /Add slot/ })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    })
  })

  describe('closing', () => {
    // JSDOM runs no CSS animation, so Radix unmounts a closed dialog at once and any title would pass.
    // Reporting an exit animation keeps the dialog mounted while it "animates closed", as a browser does.
    let animationName = 'enter'
    let computedStyleSpy: jest.SpyInstance
    beforeEach(() => {
      animationName = 'enter'
      const original = window.getComputedStyle.bind(window)
      computedStyleSpy = jest.spyOn(window, 'getComputedStyle').mockImplementation((element: Element) => {
        const real = original(element)
        return new Proxy(real, {
          get(target, property) {
            if (property === 'animationName') return animationName
            if (property === 'display') return 'block'
            const value = Reflect.get(target, property)
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      })
    })
    afterEach(() => computedStyleSpy.mockRestore())

    it('keeps the "Edit slot" title while the dialog animates closed (open and mode are separate)', () => {
      function Harness() {
        const [open, setOpen] = React.useState(true)
        return (
          <ShiftSlotDialog
            open={open}
            slot={fridaySlot}
            onOpenChange={(next) => {
              animationName = 'exit'
              setOpen(next)
            }}
            returnFocusTo={returnFocusTo}
          />
        )
      }
      renderWithStore(<Harness />)
      expect(screen.getByRole('heading', { name: 'Edit slot' })).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      // Still mounted, closing, and still the Edit title.
      const closing = screen.getByRole('dialog', { hidden: true })
      expect(closing).toHaveAttribute('data-state', 'closed')
      expect(within(closing).getByRole('heading', { name: 'Edit slot', hidden: true })).toBeInTheDocument()
      expect(within(closing).queryByRole('heading', { name: 'Add slot', hidden: true })).toBeNull()
    })
  })

  describe('focus', () => {
    it('returns focus to returnFocusTo when the dialog closes', async () => {
      function Harness() {
        const [open, setOpen] = React.useState(true)
        const opener = React.useRef<HTMLButtonElement>(null)
        return (
          <div>
            <button ref={opener} type="button">
              Edit Friday 19:00
            </button>
            <ShiftSlotDialog open={open} slot={fridaySlot} onOpenChange={setOpen} returnFocusTo={opener} />
          </div>
        )
      }
      renderWithStore(<Harness />)
      const opener = screen.getByRole('button', { name: 'Edit Friday 19:00', hidden: true })

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(opener)
      })
    })

    it('falls back to fallbackFocus when the opener has left the page (an Edit that moved the slot)', async () => {
      function Harness() {
        const [open, setOpen] = React.useState(true)
        const [showOpener, setShowOpener] = React.useState(true)
        const add = React.useRef<HTMLButtonElement>(null)
        // As the page does: a plain ref set to the clicked button, which React does not clear when the
        // button leaves the page, so it still points at the detached element.
        const opener = React.useRef<HTMLElement | null>(null)
        const captureOpener = React.useCallback((node: HTMLButtonElement | null) => {
          if (node) opener.current = node
        }, [])
        return (
          <div>
            <button ref={add} type="button">
              Add slot fallback
            </button>
            {showOpener ? (
              <button ref={captureOpener} type="button">
                Edit Friday 19:00 to 23:00
              </button>
            ) : null}
            <ShiftSlotDialog
              open={open}
              slot={fridaySlot}
              onOpenChange={(next) => {
                // The saved slot moved day: its row, and the Edit that opened the dialog, leave the page.
                setShowOpener(false)
                setOpen(next)
              }}
              returnFocusTo={opener as React.RefObject<HTMLElement>}
              fallbackFocus={add}
            />
          </div>
        )
      }
      renderWithStore(<Harness />)
      const add = screen.getByRole('button', { name: 'Add slot fallback', hidden: true })

      const opener = screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00', hidden: true })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(opener.isConnected).toBe(false)
        expect(document.activeElement).toBe(add)
      })
    })

    it('returns focus to returnFocusTo after a successful save too', async () => {
      function Harness() {
        const [open, setOpen] = React.useState(true)
        const opener = React.useRef<HTMLButtonElement>(null)
        return (
          <div>
            <button ref={opener} type="button">
              Add slot opener
            </button>
            <ShiftSlotDialog open={open} slot={null} onOpenChange={setOpen} returnFocusTo={opener} />
          </div>
        )
      }
      renderWithStore(<Harness />)
      const opener = screen.getByRole('button', { name: 'Add slot opener', hidden: true })
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '6')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(opener)
      })
    })
  })

  // Spec 0111 (AC-7): optional minimum riders on a weekly slot.
  describe('minimum riders (spec 0111, AC-7)', () => {
    const MIN_SENTENCE = 'The minimum must be a whole number from 1 to 50, or empty.'
    const MIN_OVER_SENTENCE = "The minimum can't be above the rider limit."

    it('sends minRiders as a number when set, including equal to the rider limit', async () => {
      renderAdd()
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '5' } })
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '6')
      type('shift-slot-minimum', '6')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(mockCreateSlot).toHaveBeenCalledWith({
        weekday: 5,
        startMinute: 1140,
        endMinute: 1380,
        riderCap: 6,
        minRiders: 6,
      })
    })

    it('prefills a stored minimum on Edit, and clearing it sends minRiders: null', async () => {
      renderEdit({ ...fridaySlot, minRiders: 3 })
      expect(box('shift-slot-minimum').value).toBe('3')

      type('shift-slot-minimum', '')
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(mockUpdateSlot).toHaveBeenCalledWith({
        id: 'slot-fri',
        input: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6, minRiders: null },
      })
    })

    it('leaves the minimum box empty when editing a slot with no stored minimum', () => {
      renderEdit({ ...fridaySlot, minRiders: null })
      expect(box('shift-slot-minimum').value).toBe('')
    })

    it.each([
      ['0', '0', '6', MIN_SENTENCE],
      ['51', '51', '50', MIN_SENTENCE],
      ['a negative number', '-2', '6', MIN_SENTENCE],
      ['a fraction', '2.5', '6', MIN_SENTENCE],
      ['text', 'three', '6', MIN_SENTENCE],
      ['above the rider limit', '5', '4', MIN_OVER_SENTENCE],
    ])('refuses minimum %s with its sentence and sends nothing', (_label, minimum, cap, sentence) => {
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', cap)
      type('shift-slot-minimum', minimum)
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))

      expect(problem('shift-slot-minimum')).toBe(sentence)
      expect(box('shift-slot-minimum')).toHaveAttribute('aria-invalid', 'true')
      expect(box('shift-slot-minimum')).toHaveAttribute('aria-describedby', 'shift-slot-minimum-problem')
      expect(document.activeElement).toBe(box('shift-slot-minimum'))
      expect(mockCreateSlot).not.toHaveBeenCalled()
      expect(mockUpdateSlot).not.toHaveBeenCalled()
    })

    it('raising the rider limit clears the "minimum above limit" error', () => {
      renderAdd()
      type('shift-slot-start', '19:00')
      type('shift-slot-end', '23:00')
      type('shift-slot-cap', '4')
      type('shift-slot-minimum', '5')
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
      expect(problem('shift-slot-minimum')).toBe(MIN_OVER_SENTENCE)

      type('shift-slot-cap', '6')
      expect(problem('shift-slot-minimum')).toBeNull()
    })
  })

  // Spec 0111 (AC-24): moving a slot to another weekday names the changed dates that stop applying; times only does not.
  describe('changed dates notice when moving weekday (spec 0111, AC-24)', () => {
    const coming: ComingShiftsAdminDto = {
      serverNow: '2026-12-23T10:00:00.000Z',
      shifts: [
        {
          shiftSlotId: 'slot-fri',
          date: '2026-12-25',
          startsAt: '2026-12-25T17:00:00.000Z',
          endsAt: '2026-12-25T21:00:00.000Z',
          startTime: '19:00',
          endTime: '23:00',
          started: false,
          onSchedule: true,
          closed: true,
          note: 'Christmas',
          riderCap: 0,
          usualRiderCap: 6,
          minRiders: null,
          placesTaken: 0,
          placesFree: 0,
          cover: null,
          changeSeen: '2026-12-20T10:00:00.000Z',
          riders: [],
        },
        // Unchanged date of this slot: must not appear.
        {
          shiftSlotId: 'slot-fri',
          date: '2027-01-01',
          startsAt: '2027-01-01T17:00:00.000Z',
          endsAt: '2027-01-01T21:00:00.000Z',
          startTime: '19:00',
          endTime: '23:00',
          started: false,
          onSchedule: true,
          closed: false,
          note: null,
          riderCap: 6,
          usualRiderCap: 6,
          minRiders: null,
          placesTaken: 0,
          placesFree: 6,
          cover: 'EMPTY',
          changeSeen: null,
          riders: [],
        },
      ],
      laterChanges: [
        {
          shiftSlotId: 'slot-fri',
          date: '2027-01-29',
          startTime: '19:00',
          endTime: '23:00',
          closed: true,
          riderCap: 0,
          usualRiderCap: 6,
          note: 'Local holiday',
          changeSeen: '2026-12-20T11:00:00.000Z',
        },
        // Another slot's later change: must not appear.
        {
          shiftSlotId: 'slot-sat',
          date: '2027-01-30',
          startTime: '19:00',
          endTime: '23:00',
          closed: true,
          riderCap: 0,
          usualRiderCap: 6,
          note: null,
          changeSeen: '2026-12-20T11:00:00.000Z',
        },
      ],
    }

    it('names changed dates from both coming shifts and later changes when moving weekday, not on time changes only', () => {
      renderWithStore(
        <ShiftSlotDialog open slot={fridaySlot} coming={coming} onOpenChange={onOpenChange} returnFocusTo={returnFocusTo} />,
      )
      // Changing times only: no notice.
      type('shift-slot-start', '18:00')
      type('shift-slot-end', '22:00')
      expect(screen.queryByRole('note')).toBeNull()

      // Moving to Saturday (weekday 6): names both the coming shift and the later change.
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '6' } })
      const note = screen.getByRole('note')
      expect(note).toHaveTextContent('These changed dates stop applying:')
      expect(note).toHaveTextContent('Friday, 25 December 2026')
      expect(note).toHaveTextContent('Friday, 29 January 2027')
      expect(note).not.toHaveTextContent('1 January 2027')
      expect(note).not.toHaveTextContent('30 January 2027')

      // Moving back to Friday (original weekday): notice goes away.
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '5' } })
      expect(screen.queryByRole('note')).toBeNull()
    })

    it('shows the unknown-list notice when moving weekday and coming shifts could not load', () => {
      renderWithStore(
        <ShiftSlotDialog open slot={fridaySlot} coming={undefined} onOpenChange={onOpenChange} returnFocusTo={returnFocusTo} />,
      )
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '6' } })
      expect(screen.getByRole('note')).toHaveTextContent(
        'Dates changed on this slot will stop applying. The list of them could not be loaded.',
      )
    })

    it('shows no notice when moving a slot that has no changed dates', () => {
      renderWithStore(
        <ShiftSlotDialog
          open
          slot={fridaySlot}
          coming={{ serverNow: '2026-12-23T10:00:00.000Z', shifts: [], laterChanges: [] }}
          onOpenChange={onOpenChange}
          returnFocusTo={returnFocusTo}
        />,
      )
      fireEvent.change(screen.getByLabelText('Day'), { target: { value: '6' } })
      expect(screen.queryByRole('note')).toBeNull()
    })
  })
})
