import { useRef, useState } from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { PartnerFormDialog } from './PartnerFormDialog'
import { partnersApi, useCreatePartnerMutation, useUpdatePartnerMutation } from '../../../api/partnersApi'
import { authSlice } from '@/modules/auth/slices/authSlice'
import type { PartnerAdminDto } from '../../../backend-admin-sdk'

// Spec 0079, AC-8 (admin side): saving a webhook address in Edit details, when the answer carries
// newWebhookSecret, shows that secret once in place of closing; only Done closes it; and the answer is dropped
// from the Redux store once read.

// The Radix Select of the address fields, replaced as in PartnerFormDialog.test.tsx (JSDOM cannot drive it).
jest.mock('@radix-ui/react-select', () => {
  return {
    Root: ({ children }: any) => <div>{children}</div>,
    Trigger: ({ children, ...props }: any) => (
      <button type="button" role="combobox" {...props}>
        {children}
      </button>
    ),
    Value: ({ placeholder, children }: any) => <span>{children || placeholder}</span>,
    Icon: ({ children }: any) => <span>{children}</span>,
    Portal: ({ children }: any) => <div>{children}</div>,
    Content: ({ children }: any) => <div>{children}</div>,
    Viewport: ({ children }: any) => <div>{children}</div>,
    Item: ({ children, ...props }: any) => (
      <div role="option" {...props}>
        {children}
      </div>
    ),
    ItemText: ({ children }: any) => <span>{children}</span>,
    ItemIndicator: ({ children }: any) => <span>{children}</span>,
    Group: ({ children }: any) => <div>{children}</div>,
    Label: ({ children }: any) => <div>{children}</div>,
    Separator: () => <hr />,
  }
})

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const actualPartnersApi = jest.requireActual('../../../api/partnersApi')
jest.mock('../../../api/partnersApi', () => {
  const actual = jest.requireActual('../../../api/partnersApi')
  return {
    ...actual,
    useCreatePartnerMutation: jest.fn(),
    useUpdatePartnerMutation: jest.fn(),
  }
})

const mockPrepareAdminSdk = jest.fn()
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return {
    ...actual,
    prepareAdminSdk: (...args: any[]) => mockPrepareAdminSdk(...args),
  }
})

const mockUseCreatePartnerMutation = useCreatePartnerMutation as jest.Mock
const mockUseUpdatePartnerMutation = useUpdatePartnerMutation as jest.Mock
const mockUpdate = jest.fn()
const mockUpdateReset = jest.fn()

const SECRET = 'whsec_made_by_an_address_save'

// A restaurant with no webhook address yet, so saving one makes its first secret.
const partner = {
  id: 'p1',
  name: 'Souvlaki tou Nikou',
  phoneNumber: '+302421012345',
  logo: null,
  webhookUrl: null,
  webhookSigning: null,
  usualPrepMinutes: 25,
  userId: 'u1',
  email: 'nikou@volos.test',
  pickupAddress: null,
  createdAt: new Date('2026-11-01T10:00:00Z'),
  updatedAt: new Date('2026-11-01T10:00:00Z'),
} as unknown as PartnerAdminDto

function answerWith(extra: Partial<PartnerAdminDto>) {
  mockUpdate.mockReturnValue({
    unwrap: () => Promise.resolve({ ...partner, webhookUrl: 'https://nikou.example/hook', ...extra }),
    reset: mockUpdateReset,
  })
}

// Owns the open state like the restaurant page does, so closing really closes the dialog.
function EditHarness({ onOpenChangeSpy }: { onOpenChangeSpy?: (open: boolean) => void }) {
  const [open, setOpen] = useState(true)
  const buttonRef = useRef<HTMLButtonElement>(null)
  return (
    <div>
      <button ref={buttonRef} type="button" onClick={() => setOpen(true)}>
        Edit Details
      </button>
      <PartnerFormDialog
        open={open}
        onOpenChange={(next) => {
          onOpenChangeSpy?.(next)
          setOpen(next)
        }}
        mode="update"
        partner={partner}
        returnFocusTo={buttonRef}
      />
    </div>
  )
}

function saveAddress() {
  fireEvent.change(screen.getByLabelText('Webhook URL'), { target: { value: 'https://nikou.example/hook' } })
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
}

beforeEach(() => {
  jest.clearAllMocks()
  mockUseCreatePartnerMutation.mockReturnValue([jest.fn(), { isLoading: false }])
  mockUseUpdatePartnerMutation.mockReturnValue([mockUpdate, { isLoading: false }])
})

describe('PartnerFormDialog: a webhook secret made by an edit (spec 0079, AC-8)', () => {
  it('shows the secret once in place of closing, with Copy and Done, and resets the request', async () => {
    answerWith({ newWebhookSecret: SECRET, webhookSigning: 'SIGNED' })
    const onOpenChangeSpy = jest.fn()
    render(<EditHarness onOpenChangeSpy={onOpenChangeSpy} />)

    saveAddress()

    expect(await screen.findByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()
    expect(mockUpdate).toHaveBeenCalledWith({ id: 'p1', data: { webhookUrl: 'https://nikou.example/hook' } })
    expect(screen.getByText('For Souvlaki tou Nikou.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'New signing secret' })).toHaveValue(SECRET)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
    // The form is gone: the panel replaced it.
    expect(screen.queryByRole('button', { name: /save changes/i })).toBeNull()
    expect(onOpenChangeSpy).not.toHaveBeenCalled()
    expect(mockUpdateReset).toHaveBeenCalledTimes(1)
    expect(mockToast).toHaveBeenCalledWith({ title: 'Restaurant updated successfully' })
  })

  it('has no X, and neither Escape nor a click outside closes it', async () => {
    answerWith({ newWebhookSecret: SECRET })
    const onOpenChangeSpy = jest.fn()
    render(<EditHarness onOpenChangeSpy={onOpenChangeSpy} />)
    saveAddress()
    await screen.findByRole('heading', { name: 'New signing secret' })

    expect(screen.queryByRole('button', { name: /close/i })).toBeNull()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })
    expect(screen.getByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()

    fireEvent.pointerDown(document.body)
    expect(screen.getByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()

    expect(onOpenChangeSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'New signing secret' })).toHaveValue(SECRET)
  })

  it('Done closes it, gives focus back, and opening again shows the form, not the secret', async () => {
    answerWith({ newWebhookSecret: SECRET })
    const onOpenChangeSpy = jest.fn()
    render(<EditHarness onOpenChangeSpy={onOpenChangeSpy} />)
    saveAddress()
    await screen.findByRole('heading', { name: 'New signing secret' })

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(onOpenChangeSpy).toHaveBeenCalledWith(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit Details' }))

    fireEvent.click(screen.getByRole('button', { name: 'Edit Details' }))
    expect(await screen.findByRole('heading', { name: 'Edit Details' })).toBeInTheDocument()
    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'New signing secret' })).toBeNull()
  })

  it('an answer with no newWebhookSecret closes the dialog as before, and still resets the request', async () => {
    answerWith({})
    const onOpenChangeSpy = jest.fn()
    render(<EditHarness onOpenChangeSpy={onOpenChangeSpy} />)
    saveAddress()

    await waitFor(() => expect(onOpenChangeSpy).toHaveBeenCalledWith(false))
    expect(mockUpdateReset).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'New signing secret' })).toBeNull()
  })

  it('a refused save keeps the form, shows the server\'s words, and still resets the request', async () => {
    mockUpdate.mockReturnValue({
      unwrap: () =>
        Promise.reject({ statusCode: 422, code: 'WEBHOOK_ADDRESS_NOT_HTTPS', message: 'raw server text' }),
      reset: mockUpdateReset,
    })
    const onOpenChangeSpy = jest.fn()
    render(<EditHarness onOpenChangeSpy={onOpenChangeSpy} />)
    saveAddress()

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Failed to update restaurant',
        description: 'On this instance a webhook address must start with https://.',
        variant: 'destructive',
      })
    )
    expect(mockUpdateReset).toHaveBeenCalledTimes(1)
    expect(onOpenChangeSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeInTheDocument()
  })

  it('says it in Greek', async () => {
    answerWith({ newWebhookSecret: SECRET })
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <EditHarness />
      </I18nextProvider>
    )
    fireEvent.change(screen.getByLabelText('URL webhook'), { target: { value: 'https://nikou.example/hook' } })
    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

    expect(await screen.findByRole('heading', { name: 'Νέο μυστικό υπογραφής' })).toBeInTheDocument()
    expect(screen.getByText(/Αυτό το μυστικό δεν θα ξαναφανεί/)).toBeInTheDocument()
  })
})

describe('PartnerFormDialog with a real Redux store (spec 0079, AC-8)', () => {
  it('the secret in the edit answer never stays in the Redux store', async () => {
    const store = configureStore({
      reducer: {
        [partnersApi.reducerPath]: partnersApi.reducer,
        [authSlice.name]: authSlice.reducer,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(partnersApi.middleware),
      preloadedState: { auth: { accessToken: 'admin-token' } },
    })
    const sdkUpdate = jest.fn().mockResolvedValue({
      ...partner,
      webhookUrl: 'https://nikou.example/hook',
      newWebhookSecret: 'whsec_real_store_edit_secret',
    })
    mockPrepareAdminSdk.mockReturnValue({ partners: () => ({ updatePartner: sdkUpdate }) })
    mockUseUpdatePartnerMutation.mockImplementation(actualPartnersApi.useUpdatePartnerMutation)

    render(
      <Provider store={store}>
        <EditHarness />
      </Provider>
    )
    saveAddress()

    expect(await screen.findByRole('textbox', { name: 'New signing secret' })).toHaveValue(
      'whsec_real_store_edit_secret'
    )
    expect(sdkUpdate).toHaveBeenCalledWith({
      id: 'p1',
      partnerUpdateAdminInput: { webhookUrl: 'https://nikou.example/hook' },
    })
    expect(JSON.stringify((store.getState() as any).api)).not.toContain('whsec_real_store_edit_secret')
  })
})

// Row 291 review (the blocker, seen live by /check verify): the restaurant page reads the restaurant again after
// every save and every 30 s, and each answer is a new `partner` object. The dialog used to reset on every new
// object, so the secret an address save made was wiped at once, and the form was reset under the admin's typing.
// It must reset only when it opens, or opens on another restaurant.

// The restaurant as the page holds it after the save's refetch: same id, a new object, the address and SIGNED.
const refetched = (): PartnerAdminDto =>
  ({
    ...partner,
    webhookUrl: 'https://nikou.example/hook',
    webhookSigning: 'SIGNED',
    webhookSecretCreatedAt: new Date('2026-12-17T12:49:58Z'),
    updatedAt: new Date('2026-12-17T12:49:58Z'),
  }) as unknown as PartnerAdminDto

const otherRestaurant = {
  ...partner,
  id: 'p2',
  name: 'Pita Volos',
  phoneNumber: '+302421099999',
} as unknown as PartnerAdminDto

// The page's part: it owns the open state and hands the dialog whatever `partner` object it read last.
function PageHarness({ current }: { current: PartnerAdminDto }) {
  const [open, setOpen] = useState(true)
  const buttonRef = useRef<HTMLButtonElement>(null)
  return (
    <div>
      <button ref={buttonRef} type="button" onClick={() => setOpen(true)}>
        Edit Details
      </button>
      <PartnerFormDialog open={open} onOpenChange={setOpen} mode="update" partner={current} returnFocusTo={buttonRef} />
    </div>
  )
}

function expectSecretShown() {
  expect(screen.getByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'New signing secret' })).toHaveValue(SECRET)
  expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /save changes/i })).toBeNull()
}

describe('PartnerFormDialog: a new partner object of the same restaurant (row 291 review)', () => {
  it('keeps the secret an address save made on screen when the page reads the restaurant again', async () => {
    answerWith({ newWebhookSecret: SECRET, webhookSigning: 'SIGNED' })
    const { rerender } = render(<PageHarness current={partner} />)

    saveAddress()
    await screen.findByRole('heading', { name: 'New signing secret' })

    // The refetch after the save: a new object for the same id, with the address and SIGNED.
    rerender(<PageHarness current={refetched()} />)
    expectSecretShown()

    // And the 30 s poll after it, another new object.
    rerender(<PageHarness current={refetched()} />)
    expectSecretShown()

    // Only Done closes it.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('does not reset the form under the admin\'s typing when a new object of the same restaurant arrives', () => {
    const { rerender } = render(<PageHarness current={partner} />)

    fireEvent.change(screen.getByLabelText(/restaurant name/i), { target: { value: 'Souvlaki tou Nikou Volos' } })
    fireEvent.change(screen.getByLabelText('Webhook URL'), { target: { value: 'https://nikou.example/typed' } })

    rerender(<PageHarness current={{ ...partner, updatedAt: new Date('2026-12-17T13:00:00Z') } as PartnerAdminDto} />)

    expect(screen.getByLabelText(/restaurant name/i)).toHaveValue('Souvlaki tou Nikou Volos')
    expect(screen.getByLabelText('Webhook URL')).toHaveValue('https://nikou.example/typed')
  })

  it('opening again resets: typing left after Cancel is gone, and the form shows the restaurant\'s values', async () => {
    render(<PageHarness current={partner} />)

    fireEvent.change(screen.getByLabelText(/restaurant name/i), { target: { value: 'Left half typed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: 'Edit Details' }))
    expect(await screen.findByRole('heading', { name: 'Edit Details' })).toBeInTheDocument()
    expect(screen.getByLabelText(/restaurant name/i)).toHaveValue('Souvlaki tou Nikou')
  })

  it('opening again after Done shows the form with the refetched restaurant, not the secret', async () => {
    answerWith({ newWebhookSecret: SECRET, webhookSigning: 'SIGNED' })
    const { rerender } = render(<PageHarness current={partner} />)
    saveAddress()
    await screen.findByRole('heading', { name: 'New signing secret' })
    rerender(<PageHarness current={refetched()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: 'Edit Details' }))
    expect(await screen.findByRole('heading', { name: 'Edit Details' })).toBeInTheDocument()
    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
    expect(screen.getByLabelText('Webhook URL')).toHaveValue('https://nikou.example/hook')
  })

  it('switching to another restaurant while open resets: its values show, not the secret or the typing', async () => {
    answerWith({ newWebhookSecret: SECRET, webhookSigning: 'SIGNED' })
    const { rerender } = render(<PageHarness current={partner} />)
    saveAddress()
    await screen.findByRole('heading', { name: 'New signing secret' })

    rerender(<PageHarness current={otherRestaurant} />)

    expect(screen.queryByRole('heading', { name: 'New signing secret' })).toBeNull()
    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Edit Details' })).toBeInTheDocument()
    expect(screen.getByLabelText(/restaurant name/i)).toHaveValue('Pita Volos')
    expect(screen.getByLabelText(/phone couriers call/i)).toHaveValue('+302421099999')
  })

  it('switching to another restaurant while open drops the typing for the first one', () => {
    const { rerender } = render(<PageHarness current={partner} />)
    fireEvent.change(screen.getByLabelText(/restaurant name/i), { target: { value: 'Typed for the first' } })

    rerender(<PageHarness current={otherRestaurant} />)

    expect(screen.getByLabelText(/restaurant name/i)).toHaveValue('Pita Volos')
  })
})

describe('PartnerFormDialog with a real Redux store: the page\'s refetch after the save (row 291 review)', () => {
  // The page's part, with the real getPartner query: the save invalidates the restaurant, the query reads it again,
  // and the dialog gets the new object, as on the live restaurant page.
  function LivePage() {
    const query = actualPartnersApi.useGetPartnerQuery({ id: 'p1' })
    const current: PartnerAdminDto | undefined = query.currentData
    const [open, setOpen] = useState(true)
    if (!current) return <p>Loading the restaurant</p>
    return (
      <div>
        <p data-testid="page-webhook-url">{current.webhookUrl ?? 'no address'}</p>
        <PartnerFormDialog open={open} onOpenChange={setOpen} mode="update" partner={current} />
      </div>
    )
  }

  it('keeps the secret on screen after getPartner is read again with the new address', async () => {
    const store = configureStore({
      reducer: {
        [partnersApi.reducerPath]: partnersApi.reducer,
        [authSlice.name]: authSlice.reducer,
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(partnersApi.middleware),
      preloadedState: { auth: { accessToken: 'admin-token' } },
    })
    // Each read answers a new object: the first before the save, the next ones after it.
    const sdkGet = jest
      .fn()
      .mockImplementationOnce(() => Promise.resolve({ ...partner }))
      .mockImplementation(() => Promise.resolve(refetched()))
    const sdkUpdate = jest.fn().mockResolvedValue({ ...refetched(), newWebhookSecret: SECRET })
    mockPrepareAdminSdk.mockReturnValue({ partners: () => ({ getPartner: sdkGet, updatePartner: sdkUpdate }) })
    mockUseUpdatePartnerMutation.mockImplementation(actualPartnersApi.useUpdatePartnerMutation)

    render(
      <Provider store={store}>
        <LivePage />
      </Provider>
    )
    await screen.findByRole('heading', { name: 'Edit Details' })
    expect(screen.getByTestId('page-webhook-url')).toHaveTextContent('no address')

    saveAddress()
    await screen.findByRole('heading', { name: 'New signing secret' })

    // The save invalidated the restaurant; wait until the page holds the read made after it.
    await waitFor(() => expect(sdkGet).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('page-webhook-url')).toHaveTextContent('https://nikou.example/hook'))

    expectSecretShown()
  })
})
