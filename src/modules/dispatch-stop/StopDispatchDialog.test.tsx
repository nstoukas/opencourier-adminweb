import React from 'react'
import fs from 'fs'
import path from 'path'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { BackendAdminSdk } from '../../backend-admin-sdk/src/backend-admin-sdk'
import { getBackendPaths, warnBackendAbsentOnce } from '../../test-utils/backendCopies'
import { StopDispatchDialog } from './StopDispatchDialog'

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const mockCreateStopMutation = jest.fn()
const mockUseCreateDispatchStopMutation = jest.fn()
const mockUseGetDispatchStopPreviewQuery = jest.fn()

jest.mock('../../api/dispatchStopApi', () => ({
  useCreateDispatchStopMutation: () => mockUseCreateDispatchStopMutation(),
  useGetDispatchStopPreviewQuery: (arg: unknown, options: unknown) =>
    mockUseGetDispatchStopPreviewQuery(arg, options),
}))

describe('StopDispatchDialog (spec 0014, AC-1, AC-2, AC-9, AC-12)', () => {
  const mockOnOpenChange = jest.fn()
  const returnFocusTo = { current: document.createElement('button') }

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCreateDispatchStopMutation.mockReturnValue([
      mockCreateStopMutation,
      { isLoading: false },
    ])
    mockUseGetDispatchStopPreviewQuery.mockReturnValue({
      data: {
        offersToEnd: 2,
        deliveriesToReturn: 3,
      },
      isLoading: false,
    })
  })

  describe('Stop now mode (AC-1, AC-9)', () => {
    it('shows preview counts note with plural words when counts are > 1', () => {
      mockUseGetDispatchStopPreviewQuery.mockReturnValue({
        data: { offersToEnd: 2, deliveriesToReturn: 3 },
        isLoading: false,
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      const note = screen.getByRole('note')
      expect(note).toHaveTextContent(
        "This ends 2 open offers and sends 3 deliveries not yet picked up back to waiting. Riders who lose a delivery are paid by the co-op's reassignment setting."
      )
    })

    it('shows preview counts note with singular words when counts are 1', () => {
      mockUseGetDispatchStopPreviewQuery.mockReturnValue({
        data: { offersToEnd: 1, deliveriesToReturn: 1 },
        isLoading: false,
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      const note = screen.getByRole('note')
      expect(note).toHaveTextContent(
        "This ends 1 open offer and sends 1 delivery not yet picked up back to waiting. Riders who lose a delivery are paid by the co-op's reassignment setting."
      )
    })

    it('shows loading placeholder when preview query has not resolved yet', () => {
      mockUseGetDispatchStopPreviewQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      expect(
        screen.getByText('Counting open offers and deliveries not yet picked up…')
      ).toBeInTheDocument()
    })

    it('shows error explanation when preview query errors and keeps Stop dispatch button enabled', () => {
      mockUseGetDispatchStopPreviewQuery.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      const note = screen.getByRole('note')
      expect(note).toHaveTextContent(
        'Could not count the open offers and deliveries; stopping still works.'
      )

      const submitBtn = screen.getByRole('button', { name: 'Stop dispatch' })
      expect(submitBtn).toBeEnabled()
    })

    it('sends { reason } with NO startsOn and NO endsOn when end time is unchecked', async () => {
      mockCreateStopMutation.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'stop-new-1' }),
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      // Reason defaults to HEAT; change to STORM
      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'STORM' } })

      // Check that "Set an end time" checkbox is unchecked
      const hasEndCheckbox = screen.getByLabelText(
        'Set an end time (otherwise until you restart)'
      ) as HTMLInputElement
      expect(hasEndCheckbox.checked).toBe(false)

      // Submit
      fireEvent.click(screen.getByRole('button', { name: 'Stop dispatch' }))

      await waitFor(() => {
        expect(mockCreateStopMutation).toHaveBeenCalledWith({
          reason: 'STORM',
        })
      })

      expect(mockToast).toHaveBeenCalledWith({ title: 'Dispatch is stopped.' })
      expect(mockOnOpenChange).toHaveBeenCalledWith(false)
    })

    it('sends endsOn only when "Set an end time" is checked, and never sends startsOn', async () => {
      mockCreateStopMutation.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'stop-new-2' }),
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      // Check "Set an end time"
      const hasEndCheckbox = screen.getByLabelText('Set an end time (otherwise until you restart)')
      fireEvent.click(hasEndCheckbox)

      // Fill in end date and time
      fireEvent.change(screen.getByLabelText('Ends on'), { target: { value: '2026-11-05' } })
      fireEvent.change(screen.getByLabelText('At'), { target: { value: '16:00' } })

      // Submit
      fireEvent.click(screen.getByRole('button', { name: 'Stop dispatch' }))

      await waitFor(() => {
        expect(mockCreateStopMutation).toHaveBeenCalledWith({
          reason: 'HEAT',
          endsOn: { date: '2026-11-05', time: '16:00' },
        })
      })

      // Ensure startsOn was NOT sent
      const payload = mockCreateStopMutation.mock.calls[0]?.[0]
      expect(payload).not.toHaveProperty('startsOn')

      expect(mockToast).toHaveBeenCalledWith({ title: 'Dispatch is stopped.' })
      expect(mockOnOpenChange).toHaveBeenCalledWith(false)
    })
  })

  describe('Schedule mode (AC-2)', () => {
    it('does not display preview note and skips preview query in schedule mode', () => {
      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="schedule"
          returnFocusTo={returnFocusTo}
        />
      )

      expect(screen.queryByRole('note')).not.toBeInTheDocument()
      expect(mockUseGetDispatchStopPreviewQuery).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ skip: true })
      )
    })

    it('sends startsOn and endsOn as { date, time } in Athens time', async () => {
      mockCreateStopMutation.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'stop-sched-1' }),
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="schedule"
          returnFocusTo={returnFocusTo}
        />
      )

      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'HEAT' } })
      fireEvent.change(screen.getByLabelText('Starts on'), { target: { value: '2026-07-20' } })
      fireEvent.change(screen.getByLabelText('At', { selector: '#stop-start-time' }), {
        target: { value: '12:00' },
      })
      fireEvent.change(screen.getByLabelText('Ends on'), { target: { value: '2026-07-20' } })
      fireEvent.change(screen.getByLabelText('At', { selector: '#stop-end-time' }), {
        target: { value: '17:00' },
      })

      fireEvent.click(screen.getByRole('button', { name: 'Schedule stop' }))

      await waitFor(() => {
        expect(mockCreateStopMutation).toHaveBeenCalledWith({
          reason: 'HEAT',
          startsOn: { date: '2026-07-20', time: '12:00' },
          endsOn: { date: '2026-07-20', time: '17:00' },
        })
      })

      expect(mockToast).toHaveBeenCalledWith({ title: 'The stop is scheduled.' })
      expect(mockOnOpenChange).toHaveBeenCalledWith(false)
    })

    // Row 387: the dialog opens on a day where its suggested 12:00 is still ahead. The clock is fixed, Athens time.
    describe.each([
      ['before noon', '2026-12-10T09:59:00Z', '2026-12-10'],
      ['after noon', '2026-12-10T12:00:00Z', '2026-12-11'],
    ])('default days, opened %s', (_name, now, day) => {
      beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date(now))
      })
      afterEach(() => {
        jest.useRealTimers()
      })

      it(`Schedule opens both dates on ${day}, 12:00 to 17:00`, () => {
        render(
          <StopDispatchDialog
            open={true}
            onOpenChange={mockOnOpenChange}
            mode="schedule"
            returnFocusTo={returnFocusTo}
          />
        )

        expect(screen.getByLabelText('Starts on')).toHaveValue(day)
        expect(screen.getByLabelText('At', { selector: '#stop-start-time' })).toHaveValue('12:00')
        expect(screen.getByLabelText('Ends on')).toHaveValue(day)
        expect(screen.getByLabelText('At', { selector: '#stop-end-time' })).toHaveValue('17:00')
      })

      it('Stop now still offers today as its end date', () => {
        render(
          <StopDispatchDialog open={true} onOpenChange={mockOnOpenChange} mode="now" returnFocusTo={returnFocusTo} />
        )
        fireEvent.click(screen.getByRole('checkbox'))

        expect(screen.getByLabelText('Ends on')).toHaveValue('2026-12-10')
      })
    })
  })

  describe('error handling and loading state', () => {
    it('shows backend refusal sentence when createStop mutation fails and keeps dialog open', async () => {
      mockCreateStopMutation.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            message: 'Another dispatch stop already covers part of that time.',
          }),
      })

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      fireEvent.click(screen.getByRole('button', { name: 'Stop dispatch' }))

      await waitFor(() => {
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent(
          'Another dispatch stop already covers part of that time.'
        )
      })

      expect(mockToast).not.toHaveBeenCalled()
      expect(mockOnOpenChange).not.toHaveBeenCalledWith(false)
    })

    it('submit button is disabled while loading and dialog cannot be closed', () => {
      mockUseCreateDispatchStopMutation.mockReturnValue([
        mockCreateStopMutation,
        { isLoading: true },
      ])

      render(
        <StopDispatchDialog
          open={true}
          onOpenChange={mockOnOpenChange}
          mode="now"
          returnFocusTo={returnFocusTo}
        />
      )

      const submitBtn = screen.getByRole('button', { name: /stop dispatch/i })
      expect(submitBtn).toBeDisabled()

      // Cancel button disabled
      const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
      expect(cancelBtn).toBeDisabled()
    })
  })

  describe('focus management on close (AC-12)', () => {
    it('returns focus to opening button after closing', async () => {
      function Harness() {
        const [open, setOpen] = React.useState(true)
        const buttonRef = React.useRef<HTMLButtonElement>(null)
        return (
          <div>
            <button ref={buttonRef} type="button">
              Stop now button
            </button>
            <StopDispatchDialog
              open={open}
              onOpenChange={setOpen}
              mode="now"
              returnFocusTo={buttonRef}
            />
          </div>
        )
      }

      render(<Harness />)
      const triggerBtn = screen.getByRole('button', { name: 'Stop now button', hidden: true })

      const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
      fireEvent.click(cancelBtn)

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(triggerBtn)
      })
    })
  })

  // Row 263: a stop can carry a short written reason that riders and restaurants read with it. The dialog
  // has an optional "In your words" box (at most the backend's 140), sends the words trimmed, sends no
  // reasonText at all when the box is empty, starts empty each time it opens, and words the backend's
  // refusal of a too long reason in the reader's language.
  describe('written reason (row 263)', () => {
    const resolveCreate = () =>
      mockCreateStopMutation.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'stop-new' }) })
    const renderDialog = (mode: 'now' | 'schedule', language: 'en' | 'el' = 'en') => {
      const dialog = (
        <StopDispatchDialog open={true} onOpenChange={mockOnOpenChange} mode={mode} returnFocusTo={returnFocusTo} />
      )
      return render(language === 'el' ? <I18nextProvider i18n={createI18n('el')}>{dialog}</I18nextProvider> : dialog)
    }

    // Point 1: the box, its words and its limit, both languages.
    it('shows an empty optional box "In your words (optional)", described by its hint, limited to 140, in English', () => {
      renderDialog('now')

      const box = screen.getByLabelText('In your words (optional)')
      expect(box).toHaveValue('')
      expect(box).toHaveAttribute('maxLength', '140')
      expect(box).toHaveAccessibleDescription('Riders and restaurants see this with the stop. Up to 140 characters.')
      // Optional: the submit stays enabled with the box empty.
      expect(screen.getByRole('button', { name: 'Stop dispatch' })).toBeEnabled()
    })

    it('shows the box and its hint in Greek, in both modes', () => {
      for (const mode of ['now', 'schedule'] as const) {
        const { unmount } = renderDialog(mode, 'el')
        const box = screen.getByLabelText('Με δικά σας λόγια (προαιρετικό)')
        expect(box).toHaveAttribute('maxLength', '140')
        expect(box).toHaveAccessibleDescription(
          'Οι διανομείς και τα καταστήματα το βλέπουν μαζί με την παύση. Έως 140 χαρακτήρες.'
        )
        unmount()
      }
    })

    // Point 1: the box's limit is the backend's DISPATCH_STOP_REASON_TEXT_MAX, read from the backend's file.
    it("limits the box to the backend's DISPATCH_STOP_REASON_TEXT_MAX", () => {
      const paths = getBackendPaths()
      if (paths.shouldSkip) {
        warnBackendAbsentOnce(paths.backendDir, "the written reason's limit check")
        return
      }
      const file = path.join(paths.backendDir, 'src/domains/dispatch-stop/dispatch-stop-time.ts')
      const match = fs.readFileSync(file, 'utf8').match(/DISPATCH_STOP_REASON_TEXT_MAX\s*=\s*(\d+)/)
      expect(match).not.toBeNull()

      renderDialog('now')
      expect(screen.getByLabelText('In your words (optional)')).toHaveAttribute('maxLength', match?.[1])
    })

    // Point 2: the written reason is sent, trimmed.
    it('Stop now sends the written reason trimmed, with the chosen reason and nothing else', async () => {
      resolveCreate()
      renderDialog('now')

      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'OTHER' } })
      fireEvent.change(screen.getByLabelText('In your words (optional)'), {
        target: { value: '   road closed at the port   ' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Stop dispatch' }))

      await waitFor(() => expect(mockCreateStopMutation).toHaveBeenCalledTimes(1))
      expect(mockCreateStopMutation.mock.calls[0]?.[0]).toStrictEqual({
        reason: 'OTHER',
        reasonText: 'road closed at the port',
      })
      await waitFor(() => expect(mockOnOpenChange).toHaveBeenCalledWith(false))
    })

    it('Schedule stop sends the written reason trimmed with its start and end', async () => {
      resolveCreate()
      renderDialog('schedule')

      fireEvent.change(screen.getByLabelText('In your words (optional)'), {
        target: { value: ' 41 degrees in the shade ' },
      })
      fireEvent.change(screen.getByLabelText('Starts on'), { target: { value: '2026-07-20' } })
      fireEvent.change(screen.getByLabelText('Ends on'), { target: { value: '2026-07-20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Schedule stop' }))

      await waitFor(() => expect(mockCreateStopMutation).toHaveBeenCalledTimes(1))
      expect(mockCreateStopMutation.mock.calls[0]?.[0]).toStrictEqual({
        reason: 'HEAT',
        reasonText: '41 degrees in the shade',
        startsOn: { date: '2026-07-20', time: '12:00' },
        endsOn: { date: '2026-07-20', time: '17:00' },
      })
    })

    // Point 3: an empty box sends no reasonText key at all, so the stop reads as before.
    it('an untouched box sends no reasonText key', async () => {
      resolveCreate()
      renderDialog('now')

      fireEvent.click(screen.getByRole('button', { name: 'Stop dispatch' }))

      await waitFor(() => expect(mockCreateStopMutation).toHaveBeenCalledTimes(1))
      expect(mockCreateStopMutation.mock.calls[0]?.[0]).not.toHaveProperty('reasonText')
      expect(mockCreateStopMutation.mock.calls[0]?.[0]).toStrictEqual({ reason: 'HEAT' })
    })

    it('a box of spaces only sends no reasonText key, in schedule mode too', async () => {
      resolveCreate()
      renderDialog('schedule')

      fireEvent.change(screen.getByLabelText('In your words (optional)'), { target: { value: '     ' } })
      fireEvent.click(screen.getByRole('button', { name: 'Schedule stop' }))

      await waitFor(() => expect(mockCreateStopMutation).toHaveBeenCalledTimes(1))
      expect(mockCreateStopMutation.mock.calls[0]?.[0]).not.toHaveProperty('reasonText')
    })

    // Point 4: opening the dialog again starts with an empty box.
    it('reopening the dialog starts with an empty box, also when the mode changes', () => {
      const props = { onOpenChange: mockOnOpenChange, returnFocusTo }
      const { rerender } = render(<StopDispatchDialog open={true} mode="now" {...props} />)
      fireEvent.change(screen.getByLabelText('In your words (optional)'), { target: { value: 'road closed' } })
      expect(screen.getByLabelText('In your words (optional)')).toHaveValue('road closed')

      rerender(<StopDispatchDialog open={false} mode="now" {...props} />)
      rerender(<StopDispatchDialog open={true} mode="now" {...props} />)
      expect(screen.getByLabelText('In your words (optional)')).toHaveValue('')

      fireEvent.change(screen.getByLabelText('In your words (optional)'), { target: { value: 'storm warning' } })
      rerender(<StopDispatchDialog open={false} mode="now" {...props} />)
      rerender(<StopDispatchDialog open={true} mode="schedule" {...props} />)
      expect(screen.getByLabelText('In your words (optional)')).toHaveValue('')
    })

    // Point 5: the backend's refusal of a too long reason, through the SDK's own error conversion, worded in
    // the reader's language from the copied DISPATCH_STOP_REASON_TEXT_LENGTH.
    const refusalThroughSdk = async (): Promise<unknown> => {
      const body = {
        error: true,
        result: [
          {
            code: 'DISPATCH_STOP_REASON_TEXT_LENGTH',
            message: 'Write the reason in 140 characters or fewer.',
            statusCode: 400,
          },
        ],
      }
      const fetchApi = jest.fn().mockResolvedValue({
        status: 400,
        ok: false,
        headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
        clone() {
          return this
        },
      })
      const sdk = new BackendAdminSdk({ basePath: 'http://localhost:3000', fetchApi })
      try {
        await sdk.dispatchStops().create({ reason: 'OTHER', reasonText: 'x'.repeat(141) })
      } catch (error) {
        return error
      }
      throw new Error('the SDK did not reject the refusal')
    }

    it('says the refusal of a too long reason in English and keeps the dialog open', async () => {
      const refusal = await refusalThroughSdk()
      expect(refusal).toMatchObject({ code: 'DISPATCH_STOP_REASON_TEXT_LENGTH', statusCode: 400 })
      mockCreateStopMutation.mockReturnValue({ unwrap: () => Promise.reject(refusal) })
      renderDialog('now')

      fireEvent.change(screen.getByLabelText('In your words (optional)'), { target: { value: 'road closed' } })
      fireEvent.click(screen.getByRole('button', { name: 'Stop dispatch' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Write the reason in 140 characters or fewer.')
      expect(mockToast).not.toHaveBeenCalled()
      expect(mockOnOpenChange).not.toHaveBeenCalledWith(false)
    })

    it('says the refusal of a too long reason in Greek', async () => {
      const refusal = await refusalThroughSdk()
      mockCreateStopMutation.mockReturnValue({ unwrap: () => Promise.reject(refusal) })
      renderDialog('now', 'el')

      fireEvent.change(screen.getByLabelText('Με δικά σας λόγια (προαιρετικό)'), { target: { value: 'road closed' } })
      fireEvent.click(screen.getByRole('button', { name: 'Παύση διανομών' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Γράψτε την αιτία με έως 140 χαρακτήρες.')
      expect(mockOnOpenChange).not.toHaveBeenCalledWith(false)
    })
  })
})

// Row 387: the planning refusals reach the dialog in the reader's language, by their code.
describe('StopDispatchDialog words the server\'s planning refusals (row 387)', () => {
  const RAW = 'raw server English'

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCreateDispatchStopMutation.mockReturnValue([mockCreateStopMutation, { isLoading: false }])
    mockUseGetDispatchStopPreviewQuery.mockReturnValue({ data: undefined, isLoading: false })
  })

  it.each([
    ['el', 'DISPATCH_STOP_START_PAST'],
    ['el', 'DISPATCH_STOP_END_NOT_AFTER_START'],
    ['en', 'DISPATCH_STOP_START_PAST'],
    ['en', 'DISPATCH_STOP_END_NOT_AFTER_START'],
  ] as const)('%s: %s', async (language, code) => {
    const i18n = createI18n(language)
    const sentence = i18n.t(`server.error.${code}`)
    expect(sentence).not.toContain('server.error')
    if (language === 'el') expect(sentence).toMatch(/[Α-Ωα-ω]/)
    mockCreateStopMutation.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 400, code, message: RAW }),
    })
    render(
      <I18nextProvider i18n={i18n}>
        <StopDispatchDialog
          open={true}
          onOpenChange={jest.fn()}
          mode="schedule"
          returnFocusTo={{ current: document.createElement('button') }}
        />
      </I18nextProvider>
    )

    fireEvent.submit(screen.getByLabelText(i18n.t('dispatchStop.dialog.startsOn')))

    expect(await screen.findByText(sentence)).toBeInTheDocument()
    expect(screen.queryByText(RAW)).not.toBeInTheDocument()
  })
})
