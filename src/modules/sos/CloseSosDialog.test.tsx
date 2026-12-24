import React from 'react'
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { CloseSosDialog } from './CloseSosDialog'
import { useCloseSosMutation } from '../../api/sosApi'

jest.mock('../../api/sosApi', () => ({
  useCloseSosMutation: jest.fn(),
}))

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({
      toast: mockToast,
    }),
  }
})

const mockUseCloseSosMutation = useCloseSosMutation as jest.Mock

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value')
  return value
}

// Spec 0104 (AC-21): what happened is one of four rows, inside a named group.
const rows = () => screen.getByRole('radiogroup', { name: 'What happened' })
const row = (name: string) => screen.getByRole('radio', { name })
const chosen = () => within(rows()).queryAllByRole('radio', { checked: true })
const note = () => screen.getByLabelText(/^Note/i)
const closeButton = () => screen.getByRole('button', { name: 'Close SOS' })
// The dialog's <form>, found from the rows inside it.
const form = () => present(rows().closest('form'))

describe('CloseSosDialog (spec 0022, AC-10)', () => {
  let mockCloseSos: jest.Mock
  let mockUnwrap: jest.Mock
  let onOpenChange: jest.Mock
  let returnFocusButton: HTMLButtonElement

  beforeEach(() => {
    jest.clearAllMocks()
    mockUnwrap = jest.fn()
    mockCloseSos = jest.fn().mockReturnValue({ unwrap: mockUnwrap })
    mockUseCloseSosMutation.mockReturnValue([mockCloseSos, { isLoading: false }])
    onOpenChange = jest.fn()

    returnFocusButton = document.createElement('button')
    returnFocusButton.textContent = 'Open Dialog'
    document.body.appendChild(returnFocusButton)
  })

  afterEach(() => {
    returnFocusButton.remove()
  })

  const show = (props: Partial<React.ComponentProps<typeof CloseSosDialog>> = {}) => {
    const all = {
      open: true,
      onOpenChange,
      incidentId: 'sos-123',
      riderName: 'Nikos P',
      active: true,
      riderOutcome: null,
      returnFocusTo: { current: returnFocusButton },
      ...props,
    }
    const view = render(<CloseSosDialog {...all} />)
    return { ...view, again: (more: Partial<typeof all> = {}) => view.rerender(<CloseSosDialog {...all} {...more} />) }
  }

  it('offers the four outcomes in order as rows, with no select and nothing chosen (spec 0104, AC-21)', () => {
    show()

    const radios = within(rows()).getAllByRole('radio')
    expect(radios).toHaveLength(4)
    ;['Rider safe', 'Help arrived', 'False alarm', 'Other'].forEach((name, at) => expect(radios[at]).toBe(row(name)))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(chosen()).toHaveLength(0)
  })

  it('submits {id, outcome, note} with note trimmed', async () => {
    mockUnwrap.mockResolvedValueOnce({})
    const focusRef = { current: returnFocusButton }

    render(
      <CloseSosDialog
        open={true}
        onOpenChange={onOpenChange}
        incidentId="sos-123"
        riderName="Nikos P"
        active={true}
        riderOutcome={null}
        returnFocusTo={focusRef}
      />,
    )

    fireEvent.click(screen.getByText('Help arrived'))
    fireEvent.change(note(), { target: { value: '  Ambulance arrived on site.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Close SOS' }))

    await waitFor(() => {
      expect(mockCloseSos).toHaveBeenCalledWith({
        id: 'sos-123',
        outcome: 'HELP_ARRIVED',
        note: 'Ambulance arrived on site.',
      })
    })
  })

  it('submits a blank note as null', async () => {
    mockUnwrap.mockResolvedValueOnce({})
    const focusRef = { current: returnFocusButton }

    render(
      <CloseSosDialog
        open={true}
        onOpenChange={onOpenChange}
        incidentId="sos-123"
        riderName="Nikos P"
        active={true}
        riderOutcome="RIDER_SAFE"
        returnFocusTo={focusRef}
      />,
    )

    fireEvent.change(note(), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Close SOS' }))

    await waitFor(() => {
      expect(mockCloseSos).toHaveBeenCalledWith({
        id: 'sos-123',
        outcome: 'RIDER_SAFE',
        note: null,
      })
    })
  })

  it('a note of 500 characters is sent', async () => {
    mockUnwrap.mockResolvedValueOnce({})
    show({ riderOutcome: 'RIDER_SAFE' })

    fireEvent.change(note(), { target: { value: 'a'.repeat(500) } })
    expect(note()).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByText('500 / 500')).not.toHaveClass('text-destructive')
    fireEvent.click(closeButton())

    await waitFor(() => expect(mockCloseSos).toHaveBeenCalledTimes(1))
    expect(mockCloseSos).toHaveBeenCalledWith({ id: 'sos-123', outcome: 'RIDER_SAFE', note: 'a'.repeat(500) })
  })

  it('a note over 500 characters leaves the button on, sends nothing, says so and takes the focus (AC-22)', () => {
    show({ riderOutcome: 'RIDER_SAFE' })
    fireEvent.change(note(), { target: { value: 'a'.repeat(501) } })

    expect(note()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('501 / 500')).toHaveClass('text-destructive')
    expect(closeButton()).toBeEnabled()
    fireEvent.click(closeButton())

    expect(mockCloseSos).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(note()).toHaveAccessibleDescription(/At most 500 characters\./)
    expect(note()).toHaveFocus()
    expect(note()).toHaveValue('a'.repeat(501))
  })

  it('with nothing chosen and a note too long, says both and focuses the choice, which comes first (AC-22)', () => {
    show()
    fireEvent.change(note(), { target: { value: 'a'.repeat(501) } })
    fireEvent.click(closeButton())

    expect(mockCloseSos).not.toHaveBeenCalled()
    expect(screen.getByText('Choose what happened.')).toBeInTheDocument()
    expect(screen.getByText('At most 500 characters.')).toBeInTheDocument()
    expect(row('Rider safe')).toHaveFocus()
  })

  it('a failure stands in a red box above the buttons, and the choice and the note stay (AC-23)', async () => {
    mockUnwrap.mockRejectedValueOnce({ statusCode: 500 })
    show()
    fireEvent.click(row('Other'))
    fireEvent.change(note(), { target: { value: 'Kept words' } })
    fireEvent.click(closeButton())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The SOS could not be closed. Please try again.')
    expect(alert).toHaveClass('text-destructive')
    expect(alert.compareDocumentPosition(closeButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(note().compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(row('Other')).toBeChecked()
    expect(note()).toHaveValue('Kept words')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('says what is missing and names the rows in Greek too', () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CloseSosDialog
          open={true}
          onOpenChange={onOpenChange}
          incidentId="sos-123"
          riderName="Nikos P"
          active={true}
          riderOutcome={null}
          returnFocusTo={{ current: returnFocusButton }}
        />
      </I18nextProvider>,
    )

    const group = screen.getByRole('radiogroup', { name: 'Τι συνέβη' })
    fireEvent.click(screen.getByRole('button', { name: 'Κλείσιμο SOS' }))

    expect(group).toHaveAccessibleDescription('Επιλέξτε τι συνέβη.')
    expect(mockCloseSos).not.toHaveBeenCalled()
  })

  it('a backend error (409 "This SOS has already been closed.") is shown in an alert and the dialog stays open', async () => {
    mockUnwrap.mockRejectedValueOnce({
      statusCode: 409,
      message: 'This SOS has already been closed.',
    })
    const focusRef = { current: returnFocusButton }

    render(
      <CloseSosDialog
        open={true}
        onOpenChange={onOpenChange}
        incidentId="sos-123"
        riderName="Nikos P"
        active={true}
        riderOutcome="RIDER_SAFE"
        returnFocusTo={focusRef}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Close SOS' }))

    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('This SOS has already been closed.')
    })

    // Dialog stays open
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('on success, shows toast and closes dialog', async () => {
    mockUnwrap.mockResolvedValueOnce({})
    const focusRef = { current: returnFocusButton }

    render(
      <CloseSosDialog
        open={true}
        onOpenChange={onOpenChange}
        incidentId="sos-123"
        riderName="Nikos P"
        active={true}
        riderOutcome="RIDER_SAFE"
        returnFocusTo={focusRef}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Close SOS' }))

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({ title: 'The SOS is closed.' })
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('Cancel asks to close, sends nothing, and focus returns to the opening button', async () => {
    const view = show({ riderOutcome: 'RIDER_SAFE' })

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(mockCloseSos).not.toHaveBeenCalled()
    view.again({ open: false })

    await waitFor(() => expect(returnFocusButton).toHaveFocus())
  })

  // Row 73 review: no outcome is recorded that nobody chose. The dialog starts from how the rider
  // ended it, or with nothing chosen.
  describe('the starting outcome', () => {
    it('with no rider outcome, nothing is chosen, the button is not grey and no problem is said yet', () => {
      show()

      expect(chosen()).toHaveLength(0)
      expect(closeButton()).toBeEnabled()
      expect(screen.queryByText('Choose what happened.')).not.toBeInTheDocument()
    })

    it('pressing with nothing chosen sends nothing, says it under the rows and focuses the first (AC-22)', () => {
      show()
      fireEvent.change(note(), { target: { value: 'Already typed' } })
      fireEvent.click(closeButton())

      expect(mockCloseSos).not.toHaveBeenCalled()
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(rows()).toHaveAccessibleDescription('Choose what happened.')
      expect(rows()).toHaveAttribute('aria-invalid', 'true')
      expect(row('Rider safe')).toHaveFocus()
      expect(chosen()).toHaveLength(0)
      expect(note()).toHaveValue('Already typed')
    })

    it('submitting the form itself with nothing chosen sends nothing', async () => {
      mockUnwrap.mockResolvedValue({})
      show()

      // Enter in a field does the same.
      // eslint-disable-next-line @typescript-eslint/require-await
      await act(async () => {
        fireEvent.submit(form())
      })

      expect(mockCloseSos).not.toHaveBeenCalled()
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('choosing a row takes the problem away and sends that outcome', async () => {
      mockUnwrap.mockResolvedValueOnce({})
      show()
      fireEvent.click(closeButton())
      fireEvent.click(row('Other'))
      expect(screen.queryByText('Choose what happened.')).not.toBeInTheDocument()
      fireEvent.click(closeButton())

      await waitFor(() => {
        expect(mockCloseSos).toHaveBeenCalledWith({ id: 'sos-123', outcome: 'OTHER', note: null })
      })
    })

    it('after the rider pressed "False alarm", starts on False alarm', () => {
      show({ riderOutcome: 'FALSE_ALARM', active: false })

      expect(row('False alarm')).toBeChecked()
      expect(chosen()).toHaveLength(1)
    })

    it('after the rider pressed "I\'m safe", starts on Rider safe', () => {
      show({ riderOutcome: 'RIDER_SAFE', active: false })

      expect(row('Rider safe')).toBeChecked()
      expect(chosen()).toHaveLength(1)
    })

    it('a dialog opened again starts clean', () => {
      const view = show()
      fireEvent.change(note(), { target: { value: 'Old words' } })
      fireEvent.click(closeButton())
      view.again({ open: false })
      view.again({ open: true })

      expect(note()).toHaveValue('')
      expect(screen.queryByText('Choose what happened.')).not.toBeInTheDocument()
    })
  })

  // The page reads the incident again while the dialog is open, so how the rider ended it can arrive then.
  describe('the rider ends the SOS while the dialog is open', () => {
    it('keeps the row the admin chose and the note they typed', () => {
      const view = show()
      fireEvent.click(row('Help arrived'))
      fireEvent.change(note(), { target: { value: 'My own words' } })

      view.again({ riderOutcome: 'RIDER_SAFE', active: false })

      expect(row('Help arrived')).toBeChecked()
      expect(chosen()).toHaveLength(1)
      expect(note()).toHaveValue('My own words')
    })

    it('with nothing chosen, chooses how the rider ended it and keeps the note', () => {
      const view = show()
      fireEvent.change(note(), { target: { value: 'My own words' } })
      expect(chosen()).toHaveLength(0)

      view.again({ riderOutcome: 'RIDER_SAFE', active: false })

      expect(row('Rider safe')).toBeChecked()
      expect(chosen()).toHaveLength(1)
      expect(note()).toHaveValue('My own words')
    })

    it('opened again after closing starts afresh, on how the rider ended it', () => {
      const view = show()
      fireEvent.click(row('Help arrived'))
      fireEvent.change(note(), { target: { value: 'Old words' } })
      view.again({ riderOutcome: 'RIDER_SAFE', active: false })
      view.again({ open: false, riderOutcome: 'RIDER_SAFE', active: false })
      view.again({ open: true, riderOutcome: 'RIDER_SAFE', active: false })

      expect(row('Rider safe')).toBeChecked()
      expect(chosen()).toHaveLength(1)
      expect(note()).toHaveValue('')
    })
  })

  // Review "untested guards": while the close is on its way, nothing sends it twice and nothing
  // closes the dialog under it.
  describe('while the close is in flight (isLoading)', () => {
    beforeEach(() => {
      mockUseCloseSosMutation.mockReturnValue([mockCloseSos, { isLoading: true }])
    })

    const renderLoading = () =>
      render(
        <CloseSosDialog
          open={true}
          onOpenChange={onOpenChange}
          incidentId="sos-123"
          riderName="Nikos P"
          active={true}
          riderOutcome="RIDER_SAFE"
          returnFocusTo={{ current: returnFocusButton }}
        />,
      )

    it('a submit calls the mutation zero times', async () => {
      renderLoading()

      // The spinner beside the label adds to the button's name, so match the label within it.
      expect(screen.getByRole('button', { name: /Close SOS/ })).toBeDisabled()
      // eslint-disable-next-line @typescript-eslint/require-await
      await act(async () => {
        fireEvent.submit(form())
      })

      expect(mockCloseSos).toHaveBeenCalledTimes(0)
    })

    it('the rows are off and the note cannot be typed in', () => {
      renderLoading()

      expect(row('Other')).toBeDisabled()
      expect(note()).toHaveAttribute('readonly')
    })

    it('Escape does not close it', () => {
      renderLoading()

      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })

      expect(onOpenChange).not.toHaveBeenCalledWith(false)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('Cancel is disabled and a click on it does not close it', () => {
      renderLoading()

      const cancel = screen.getByRole('button', { name: 'Cancel' })
      expect(cancel).toBeDisabled()
      fireEvent.click(cancel)

      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })
})

// Row 387: a colleague closed it first. The refusal carries SOS_CLOSED and reads in the admin's language.
describe('CloseSosDialog, already closed (row 387)', () => {
  it.each([
    ['el', 'Αυτό το SOS έχει ήδη κλείσει.', 'Κλείσιμο SOS'],
    ['en', 'This SOS has already been closed.', 'Close SOS'],
  ] as const)('%s', async (language, sentence, button) => {
    const unwrap = jest.fn().mockRejectedValue({ statusCode: 409, code: 'SOS_CLOSED', message: 'raw server English' })
    mockUseCloseSosMutation.mockReturnValue([jest.fn(() => ({ unwrap })), { isLoading: false }])
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <CloseSosDialog
          open={true}
          onOpenChange={jest.fn()}
          incidentId="sos-123"
          riderName="Nikos P"
          active={true}
          riderOutcome="RIDER_SAFE"
          returnFocusTo={{ current: document.createElement('button') }}
        />
      </I18nextProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: button }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(sentence))
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw server English')
  })
})
