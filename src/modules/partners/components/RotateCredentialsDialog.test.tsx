import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { RotateCredentialsDialog } from './RotateCredentialsDialog'
import { useRotatePartnerPasswordMutation } from '../../../api/partnersApi'

jest.mock('../../../api/partnersApi', () => ({
  useRotatePartnerPasswordMutation: jest.fn(),
}))

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const mockRotatePasswordMutation = jest.fn()
let mockRequestReset = jest.fn()
const mockUseRotatePartnerPasswordMutation = useRotatePartnerPasswordMutation as jest.Mock

describe('RotateCredentialsDialog component', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequestReset = jest.fn()
    mockRotatePasswordMutation.mockReturnValue({
      unwrap: () => Promise.resolve({ apiKey: null }),
      reset: mockRequestReset,
    })
    mockUseRotatePartnerPasswordMutation.mockReturnValue([
      mockRotatePasswordMutation,
      { isLoading: false },
    ])
  })

  it('keeps submit button disabled until passwords match and are at least 8 characters', () => {
    render(
      <RotateCredentialsDialog
        open={true}
        onOpenChange={jest.fn()}
        partnerId="p1"
        partnerName="Souvlaki tou Nikou"
        hasApiKey={false}
      />
    )

    const submitBtn = screen.getByRole('button', { name: /^set new password$/i })
    expect(submitBtn).toBeDisabled()

    const newPwInput = screen.getByLabelText('New password')
    const confirmPwInput = screen.getByLabelText('Confirm new password')

    // Fill <8 chars
    fireEvent.change(newPwInput, { target: { value: 'short' } })
    fireEvent.change(confirmPwInput, { target: { value: 'short' } })
    expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument()
    expect(submitBtn).toBeDisabled()

    // Fill mismatch
    fireEvent.change(newPwInput, { target: { value: 'newpassword123' } })
    fireEvent.change(confirmPwInput, { target: { value: 'different123' } })
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
    expect(submitBtn).toBeDisabled()

    // Fill matching valid password
    fireEvent.change(confirmPwInput, { target: { value: 'newpassword123' } })
    expect(submitBtn).not.toBeDisabled()
  })

  it('with apiKey: null toasts and closes the dialog, calling request.reset() (spec 0037, AC-1, AC-13)', async () => {
    mockRotatePasswordMutation.mockReturnValue({
      unwrap: () => Promise.resolve({ apiKey: null }),
      reset: mockRequestReset,
    })
    const onOpenChangeMock = jest.fn()

    render(
      <RotateCredentialsDialog
        open={true}
        onOpenChange={onOpenChangeMock}
        partnerId="p1"
        partnerName="Souvlaki tou Nikou"
        hasApiKey={false}
      />
    )

    // In the password step, the corner Close button is present
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'newpassword123' },
    })
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'newpassword123' },
    })

    fireEvent.click(screen.getByRole('button', { name: /^set new password$/i }))

    await waitFor(() => {
      expect(mockRotatePasswordMutation).toHaveBeenCalledTimes(1)
      expect(mockRotatePasswordMutation).toHaveBeenCalledWith({
        id: 'p1',
        password: 'newpassword123',
      })
      expect(mockRequestReset).toHaveBeenCalledTimes(1)
      expect(mockToast).toHaveBeenCalledWith({ title: 'Password updated for Souvlaki tou Nikou.' })
      expect(onOpenChangeMock).toHaveBeenCalledWith(false)
    })
    expect(screen.queryByText(/password set for souvlaki tou nikou/i)).toBeNull()
  })

  it('with apiKey present shows the key panel, calls request.reset(), hides Close, focuses key and only Done closes (spec 0037, AC-1, AC-13)', async () => {
    mockRotatePasswordMutation.mockReturnValue({
      unwrap: () => Promise.resolve({ apiKey: 'ock_rotated_secret_key_789' }),
      reset: mockRequestReset,
    })
    const onOpenChangeMock = jest.fn()

    render(
      <RotateCredentialsDialog
        open={true}
        onOpenChange={onOpenChangeMock}
        partnerId="p1"
        partnerName="Souvlaki tou Nikou"
        hasApiKey={true}
      />
    )

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'newpassword123' },
    })
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'newpassword123' },
    })

    fireEvent.click(screen.getByRole('button', { name: /^set new password$/i }))

    await waitFor(() => {
      expect(mockRotatePasswordMutation).toHaveBeenCalledTimes(1)
      expect(mockRequestReset).toHaveBeenCalledTimes(1)
      // AC-13: Does NOT toast and does NOT close
      expect(mockToast).not.toHaveBeenCalled()
      expect(onOpenChangeMock).not.toHaveBeenCalled()
    })

    // Shows "Password set for <name>" title and description
    expect(screen.getByRole('heading', { name: 'Password set for Souvlaki tou Nikou' })).toBeInTheDocument()
    expect(
      screen.getByText(/this restaurant also had an api key: it was replaced too, so the old key stopped working/i)
    ).toBeInTheDocument()

    // Key step renders no element named "Close" (hideCloseButton={true})
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()

    // Key is shown in read-only input and has focus (autoFocus)
    const keyInput = screen.getByRole('textbox', { name: 'New API key' }) as HTMLInputElement
    expect(keyInput.value).toBe('ock_rotated_secret_key_789')
    expect(keyInput).toHaveAttribute('readOnly')
    expect(document.activeElement).toBe(keyInput)

    // Escape does not close the dialog while the key panel is shown
    fireEvent.keyDown(document.body, { key: 'Escape', code: 'Escape' })
    expect(onOpenChangeMock).not.toHaveBeenCalled()

    // Clicking Done closes the dialog
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onOpenChangeMock).toHaveBeenCalledWith(false)
  })

  it('calls request.reset() on failure and displays error message in dialog', async () => {
    mockRotatePasswordMutation.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 400, message: 'Server error updating password' }),
      reset: mockRequestReset,
    })

    render(
      <RotateCredentialsDialog
        open={true}
        onOpenChange={jest.fn()}
        partnerId="p1"
        partnerName="Souvlaki tou Nikou"
        hasApiKey={false}
      />
    )

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'newpassword123' },
    })
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'newpassword123' },
    })

    fireEvent.click(screen.getByRole('button', { name: /^set new password$/i }))

    await waitFor(() => {
      expect(mockRotatePasswordMutation).toHaveBeenCalledTimes(1)
      expect(mockRequestReset).toHaveBeenCalledTimes(1)
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('Server error updating password')
    })
  })

  it('is titled "Set New Password for <name>" (spec 0024, AC-2)', () => {
    render(
      <RotateCredentialsDialog
        open={true}
        onOpenChange={jest.fn()}
        partnerId="p1"
        partnerName="Souvlaki tou Nikou"
        hasApiKey={false}
      />
    )

    expect(screen.getByRole('heading', { name: 'Set New Password for Souvlaki tou Nikou' })).toBeInTheDocument()
  })

  it('names its submit button "Set New Password", like its title (row 91 review)', () => {
    render(
      <RotateCredentialsDialog
        open={true}
        onOpenChange={jest.fn()}
        partnerId="p1"
        partnerName="Souvlaki tou Nikou"
        hasApiKey={false}
      />
    )

    expect(screen.getByRole('button', { name: 'Set New Password' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /rotate password/i })).toBeNull()
  })

  it('gives focus back to the returnFocusTo button after it closes (row 91 review)', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(true)
      const buttonRef = React.useRef<HTMLButtonElement>(null)
      return (
        <div>
          <button ref={buttonRef} type="button">
            Open password dialog
          </button>
          <RotateCredentialsDialog
            open={open}
            onOpenChange={setOpen}
            partnerId="p1"
            partnerName="Souvlaki tou Nikou"
            returnFocusTo={buttonRef}
            hasApiKey={false}
          />
        </div>
      )
    }

    render(<Harness />)
    const openButton = screen.getByRole('button', { name: 'Open password dialog', hidden: true })

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(openButton)
    })
  })

  // Row 257: warn on the first step before confirming when the restaurant has an API key.
  describe('first-step API key replacement warning (row 257)', () => {
    it('shows the API key replacement warning on the first step before any submit when hasApiKey is true', () => {
      render(
        <RotateCredentialsDialog
          open={true}
          onOpenChange={jest.fn()}
          partnerId="p1"
          partnerName="Souvlaki tou Nikou"
          hasApiKey={true}
        />
      )

      // Warning appears immediately on step 1, without submitting anything.
      expect(mockRotatePasswordMutation).not.toHaveBeenCalled()
      const note = screen.getByRole('note')
      expect(note).toHaveTextContent(
        "The restaurant's API key is replaced too. The old key stops working immediately. The new one will be shown here once, right after you set the password."
      )
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('shows the Greek API key replacement warning on the first step when hasApiKey is true', () => {
      // Create an isolated Greek i18n instance for this test (jest.setup.js keeps the default in English).
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <RotateCredentialsDialog
            open={true}
            onOpenChange={jest.fn()}
            partnerId="p1"
            partnerName="Σουβλάκι του Νίκου"
            hasApiKey={true}
          />
        </I18nextProvider>
      )

      const note = screen.getByRole('note')
      expect(note).toHaveTextContent(
        'Αντικαθίσταται και το κλειδί API του καταστήματος. Το παλιό σταματά αμέσως να λειτουργεί. Το νέο θα εμφανιστεί εδώ μία μόνο φορά, μόλις ορίσετε τον κωδικό.'
      )
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('omits the API key replacement warning when hasApiKey is false', () => {
      render(
        <RotateCredentialsDialog
          open={true}
          onOpenChange={jest.fn()}
          partnerId="p1"
          partnerName="Souvlaki tou Nikou"
          hasApiKey={false}
        />
      )

      expect(screen.queryByRole('note')).toBeNull()
      expect(screen.queryByText(/API key is replaced too/i)).toBeNull()
    })

    it('gives the warning box role="note" so a server error stays the dialog’s only role="alert"', async () => {
      mockRotatePasswordMutation.mockReturnValue({
        unwrap: () => Promise.reject({ statusCode: 400, message: 'Server error updating password' }),
        reset: mockRequestReset,
      })

      render(
        <RotateCredentialsDialog
          open={true}
          onOpenChange={jest.fn()}
          partnerId="p1"
          partnerName="Souvlaki tou Nikou"
          hasApiKey={true}
        />
      )

      // Before submitting, the warning uses role="note" and there is no alert in the dialog.
      expect(screen.getByRole('note')).toHaveTextContent(/API key is replaced too/i)
      expect(screen.queryByRole('alert')).toBeNull()

      fireEvent.change(screen.getByLabelText('New password'), {
        target: { value: 'newpassword123' },
      })
      fireEvent.change(screen.getByLabelText('Confirm new password'), {
        target: { value: 'newpassword123' },
      })
      fireEvent.click(screen.getByRole('button', { name: /^set new password$/i }))

      await waitFor(() => {
        expect(mockRequestReset).toHaveBeenCalledTimes(1)
        const alerts = screen.getAllByRole('alert')
        expect(alerts).toHaveLength(1)
        expect(alerts[0]).toHaveTextContent('Server error updating password')
      })

      // The warning stays a note alongside the error alert.
      expect(screen.getByRole('note')).toHaveTextContent(/API key is replaced too/i)
    })

    it('replaces the first-step warning with the new API key panel after submit', async () => {
      mockRotatePasswordMutation.mockReturnValue({
        unwrap: () => Promise.resolve({ apiKey: 'ock_new_key_after_warning' }),
        reset: mockRequestReset,
      })
      const onOpenChangeMock = jest.fn()

      render(
        <RotateCredentialsDialog
          open={true}
          onOpenChange={onOpenChangeMock}
          partnerId="p1"
          partnerName="Souvlaki tou Nikou"
          hasApiKey={true}
        />
      )

      expect(screen.getByRole('note')).toHaveTextContent(/API key is replaced too/i)

      fireEvent.change(screen.getByLabelText('New password'), {
        target: { value: 'newpassword123' },
      })
      fireEvent.change(screen.getByLabelText('Confirm new password'), {
        target: { value: 'newpassword123' },
      })
      fireEvent.click(screen.getByRole('button', { name: /^set new password$/i }))

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Password set for Souvlaki tou Nikou' })).toBeInTheDocument()
      })

      // Step 1's warning note is gone; step 2 shows the new key once and keeps only Done as close.
      expect(screen.queryByRole('note')).toBeNull()
      expect(mockRequestReset).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('textbox', { name: 'New API key' })).toHaveValue('ock_new_key_after_warning')
      expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(onOpenChangeMock).toHaveBeenCalledWith(false)
    })
  })
})
