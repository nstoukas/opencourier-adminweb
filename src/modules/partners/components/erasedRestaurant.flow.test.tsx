// Row 296 (spec 0078, AC-19): a restaurant whose name was erased for good cannot be enabled, edited, or given a new
// password or API key. The server answers 409 RESTAURANT_ERASED. Each real component is exercised through the real
// Redux store, RTK Query partnersApi and hand-edited BackendAdminSdk; only fetch is replaced.
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { Toaster, toast } from '@/admin-web-components'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { PartnerAvailabilityCard } from './PartnerAvailabilityCard'
import { PartnerFormDialog } from './PartnerFormDialog'
import { RotateCredentialsDialog } from './RotateCredentialsDialog'
import { PartnerApiKeyCard } from './PartnerApiKeyCard'
import { PartnerWebhookCard } from './PartnerWebhookCard'

const mockFetch = jest.fn()

// Replace only prepareAdminSdk so every call still goes through the real BackendAdminSdk and its error middleware.
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../../api').prepareAdminSdk as jest.Mock

// PartnerFormDialog includes PickupAddressFields, whose Radix Select needs a JSDOM-safe stand-in.
jest.mock('@radix-ui/react-select', () => {
  const ReactMod = require('react') as typeof import('react')
  const SelectContext = ReactMod.createContext<{ onValueChange?: (v: string) => void }>({})
  return {
    Root: ({ children, onValueChange }: any) => (
      <SelectContext.Provider value={{ onValueChange }}>
        <div>{children}</div>
      </SelectContext.Provider>
    ),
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
    Item: ({ children, value, ...props }: any) => {
      const { onValueChange } = ReactMod.useContext(SelectContext)
      return (
        <div role="option" onClick={() => onValueChange && onValueChange(value)} {...props}>
          {children}
        </div>
      )
    },
    ItemText: ({ children }: any) => <span>{children}</span>,
    ItemIndicator: ({ children }: any) => <span>{children}</span>,
    Group: ({ children }: any) => <div>{children}</div>,
    Label: ({ children }: any) => <div>{children}</div>,
    Separator: () => <hr />,
  }
})

const EXPECTED = {
  en: "This restaurant's details were erased, so it can't be enabled or changed. Create a new one.",
  el: 'Τα στοιχεία του καταστήματος διαγράφηκαν, οπότε δεν ενεργοποιείται ούτε αλλάζει. Φτιάξτε νέο.',
} as const

// What fetch returns, as far as the hand-edited SDK reads it (jsdom has no global Response).
function jsonReply(status: number, body: unknown) {
  const response = {
    status,
    ok: status < 400,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => response,
  }
  return response
}

// The backend's 409 refusal shape from ResponseFormatMiddleware. Using a distinct fallback message proves the UI
// translates the code from resources/{en,el}/server.ts rather than echoing the server's raw message.
function erasedRefusal(message = 'RESTAURANT_ERASED (server fallback)') {
  return jsonReply(409, {
    error: true,
    result: { code: 'RESTAURANT_ERASED', message, statusCode: 409 },
  })
}

// Row 297: the page now hides these buttons once it knows of an erase, so the 409 is met only by a page read before it:
// the restaurant still has its email there, and no personalErasedAt.
const erasedPartner = (overrides: Partial<PartnerAdminDto> = {}): PartnerAdminDto => ({
  id: 'p-1',
  name: 'Πρώην κατάστημα',
  phoneNumber: null,
  logo: null,
  webhookUrl: null,
  usualPrepMinutes: 15,
  userId: 'u-1',
  email: 'taverna@volos.gr',
  apiKeyCreatedAt: null,
  pickupAddress: {
    id: 'loc-1',
    street: 'Ermou',
    houseNumber: '120',
    city: 'Volos',
    state: 'Thessaly',
    zipCode: '38221',
    countryCode: 'GR' as any,
    latitude: 39.3628,
    longitude: 22.9435,
    formattedAddress: 'Ermou 120, Volos, Thessaly, 38221 GR',
    createdAt: new Date('2020-01-01T00:00:00.000Z'),
    stateCode: null,
  } as any,
  createdAt: new Date('2020-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-06-11T02:40:00.000Z'),
  availability: {
    busyExtraMinutes: null,
    pausedUntil: null,
    disabledAt: new Date('2021-06-10T09:00:00.000Z'),
    disabledReason: null,
    acceptingOrders: false,
    notAcceptingReason: 'The co-op has disabled this restaurant.',
    notAcceptingCode: null,
    notAcceptingParams: null,
  },
  ...overrides,
})

function renderWithStore(ui: React.ReactElement, language: 'en' | 'el') {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockFetch })
  )
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        {ui}
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
}

let routes: Record<string, () => unknown>

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, 'error').mockImplementation(() => undefined)
  // Clear the shared module-level toast slot so a toast from an earlier test never lingers on screen.
  toast({ title: '' }).dismiss()
  routes = {
    'GET /api/admin/v1/partner/p-1/availability-changes': () => jsonReply(200, []),
    'GET /api/admin/v1/partner/p-1/webhook-messages': () =>
      jsonReply(200, { lastDeliveredAt: null, waitingCount: 0, givenUpCount: 0, givenUp: [] }),
    'POST /api/admin/v1/partner/p-1/enable': () => erasedRefusal(),
    'PATCH /api/admin/v1/partner/p-1': () => erasedRefusal(),
    'POST /api/admin/v1/partner/p-1/rotate-password': () => erasedRefusal(),
    'POST /api/admin/v1/partner/p-1/api-key': () => erasedRefusal(),
    'POST /api/admin/v1/partner/p-1/webhook-secret': () => erasedRefusal(),
  }
  mockFetch.mockImplementation((url: string, init: RequestInit) => {
    const pathname = new URL(url).pathname
    const key = `${init.method} ${pathname}`
    const handler = routes[key]
    if (!handler) return Promise.reject(new Error(`Unexpected request: ${key}`))
    return Promise.resolve(handler())
  })
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('409 RESTAURANT_ERASED in the admin’s language, never the raw code (row 296, AC-19)', () => {
  describe('Enable (PartnerAvailabilityCard)', () => {
    it.each([
      ['en', 'Enable'],
      ['el', 'Ενεργοποίηση'],
    ] as const)('%s: shows the translated sentence in a toast and never the raw code', async (language, buttonName) => {
      renderWithStore(<PartnerAvailabilityCard partner={erasedPartner()} />, language)
      expect(screen.queryByText(EXPECTED[language])).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: buttonName }))

      expect(await screen.findByText(EXPECTED[language])).toBeInTheDocument()
      expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
    })

    it('in Greek, shows the Greek sentence even when the server sends the real English message', async () => {
      routes['POST /api/admin/v1/partner/p-1/enable'] = () => erasedRefusal(EXPECTED.en)
      renderWithStore(<PartnerAvailabilityCard partner={erasedPartner()} />, 'el')
      expect(screen.queryByText(EXPECTED.el)).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Ενεργοποίηση' }))

      expect(await screen.findByText(EXPECTED.el)).toBeInTheDocument()
      expect(document.body).not.toHaveTextContent(EXPECTED.en)
      expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
    })
  })

  describe('Edit (PartnerFormDialog)', () => {
    it.each([
      ['en', 'Restaurant name', 'Save Changes'],
      ['el', 'Όνομα καταστήματος', 'Αποθήκευση αλλαγών'],
    ] as const)(
      '%s: shows the translated sentence in the error toast, keeps the dialog open, and never shows the raw code',
      async (language, nameLabel, saveLabel) => {
        const onOpenChange = jest.fn()
        renderWithStore(
          <PartnerFormDialog open={true} onOpenChange={onOpenChange} mode="update" partner={erasedPartner()} />,
          language
        )
        expect(screen.queryByText(EXPECTED[language])).toBeNull()

        fireEvent.change(screen.getByLabelText(nameLabel), { target: { value: 'New Name' } })
        fireEvent.click(screen.getByRole('button', { name: saveLabel }))

        expect(await screen.findByText(EXPECTED[language])).toBeInTheDocument()
        expect(onOpenChange).not.toHaveBeenCalledWith(false)
        expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
      }
    )
  })

  describe('New password (RotateCredentialsDialog)', () => {
    it.each([
      ['en', 'New password', 'Confirm new password', 'Set New Password'],
      ['el', 'Νέος κωδικός πρόσβασης', 'Επιβεβαίωση νέου κωδικού', 'Ορισμός κωδικού'],
    ] as const)(
      '%s: shows the translated sentence inside the dialog alert, keeps it open, and never shows the raw code',
      async (language, pwLabel, confirmLabel, submitLabel) => {
        const onOpenChange = jest.fn()
        renderWithStore(
          <RotateCredentialsDialog
            open={true}
            onOpenChange={onOpenChange}
            partnerId="p-1"
            partnerName="Πρώην κατάστημα"
            hasApiKey={false}
          />,
          language
        )
        expect(screen.queryByText(EXPECTED[language])).toBeNull()

        fireEvent.change(screen.getByLabelText(pwLabel), { target: { value: 'newpassword123' } })
        fireEvent.change(screen.getByLabelText(confirmLabel), { target: { value: 'newpassword123' } })
        fireEvent.click(screen.getByRole('button', { name: submitLabel }))

        const dialog = screen.getByRole('dialog')
        expect(await within(dialog).findByRole('alert')).toHaveTextContent(EXPECTED[language])
        expect(onOpenChange).not.toHaveBeenCalledWith(false)
        expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
      }
    )
  })

  describe('New API key (PartnerApiKeyCard)', () => {
    it.each([
      ['en', 'New API key'],
      ['el', 'Νέο κλειδί API'],
    ] as const)(
      '%s (no existing key): shows the translated sentence in a toast and never the raw code',
      async (language, newKeyLabel) => {
        renderWithStore(<PartnerApiKeyCard partner={erasedPartner({ apiKeyCreatedAt: null })} />, language)
        expect(screen.queryByText(EXPECTED[language])).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: newKeyLabel }))

        expect(await screen.findByText(EXPECTED[language])).toBeInTheDocument()
        expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
      }
    )

    it.each([
      ['en', 'New API key', 'Make a new key'],
      ['el', 'Νέο κλειδί API', 'Δημιουργία νέου κλειδιού'],
    ] as const)(
      '%s (replacing an existing key): shows the translated sentence inside the dialog alert and never the raw code',
      async (language, newKeyLabel, confirmLabel) => {
        renderWithStore(
          <PartnerApiKeyCard partner={erasedPartner({ apiKeyCreatedAt: new Date('2025-01-01T10:00:00.000Z') })} />,
          language
        )
        expect(screen.queryByText(EXPECTED[language])).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: newKeyLabel }))
        const dialog = screen.getByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: confirmLabel }))

        expect(await within(dialog).findByRole('alert')).toHaveTextContent(EXPECTED[language])
        expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
      }
    )
  })

  describe('New secret (PartnerWebhookCard, spec 0079 AC-8)', () => {
    it.each([
      ['en', 'New secret'],
      ['el', 'Νέο μυστικό'],
    ] as const)(
      '%s (no secret yet): shows the translated sentence in a toast and never the raw code',
      async (language, newSecretLabel) => {
        renderWithStore(
          <PartnerWebhookCard
            partner={erasedPartner({
              webhookUrl: 'https://taverna.example/hook',
              webhookSigning: 'UNSIGNED',
              webhookSecretCreatedAt: null,
            })}
          />,
          language
        )
        expect(screen.queryByText(EXPECTED[language])).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: newSecretLabel }))

        expect(await screen.findByText(EXPECTED[language])).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
      }
    )

    it.each([
      ['en', 'New secret', 'Make a new secret'],
      ['el', 'Νέο μυστικό', 'Νέο μυστικό'],
    ] as const)(
      '%s (replacing an existing secret of a signed restaurant): shows the translated sentence inside the dialog alert and never the raw code',
      async (language, newSecretLabel, confirmLabel) => {
        renderWithStore(
          <PartnerWebhookCard
            partner={erasedPartner({
              webhookUrl: 'https://taverna.example/hook',
              webhookSigning: 'SIGNED',
              webhookSecretCreatedAt: new Date('2025-01-01T10:00:00.000Z'),
            })}
          />,
          language
        )
        expect(screen.queryByText(EXPECTED[language])).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: newSecretLabel }))
        const dialog = screen.getByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: confirmLabel }))

        expect(await within(dialog).findByRole('alert')).toHaveTextContent(EXPECTED[language])
        expect(within(dialog).queryByRole('textbox')).toBeNull()
        expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
      }
    )

    it('in Greek, shows the Greek sentence even when the server sends the real English message', async () => {
      routes['POST /api/admin/v1/partner/p-1/webhook-secret'] = () => erasedRefusal(EXPECTED.en)
      renderWithStore(
        <PartnerWebhookCard
          partner={erasedPartner({
            webhookUrl: 'https://taverna.example/hook',
            webhookSigning: 'SIGNED',
            webhookSecretCreatedAt: new Date('2025-01-01T10:00:00.000Z'),
          })}
        />,
        'el'
      )

      fireEvent.click(screen.getByRole('button', { name: 'Νέο μυστικό' }))
      const dialog = screen.getByRole('dialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Νέο μυστικό' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(EXPECTED.el)
      expect(document.body).not.toHaveTextContent(EXPECTED.en)
      expect(document.body).not.toHaveTextContent('RESTAURANT_ERASED')
    })
  })
})
