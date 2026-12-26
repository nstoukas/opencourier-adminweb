import React from 'react'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { PartnerWebhookCard } from './PartnerWebhookCard'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import {
  partnersApi,
  useCreatePartnerWebhookSecretMutation,
  useGetPartnerWebhookMessagesQuery,
  useResendPartnerWebhookMessageMutation,
} from '../../../api/partnersApi'
import { authSlice } from '@/modules/auth/slices/authSlice'
import type {
  PartnerAdminDto,
  PartnerWebhookMessageAdminDto,
  PartnerWebhookMessagesAdminDto,
} from '../../../backend-admin-sdk'

// Spec 0079: the restaurant page's "Messages to its own system" card. Written from the spec's acceptance
// criteria (AC-8 the secret shown once, AC-9 signing unavailable, AC-11 the card's contents, AC-13 Send again).

const actualPartnersApi = jest.requireActual('../../../api/partnersApi')

// The three hooks are replaced by mocks; the real ones are put back for the real store tests below.
jest.mock('../../../api/partnersApi', () => {
  const actual = jest.requireActual('../../../api/partnersApi')
  return {
    ...actual,
    useCreatePartnerWebhookSecretMutation: jest.fn(),
    useGetPartnerWebhookMessagesQuery: jest.fn(),
    useResendPartnerWebhookMessageMutation: jest.fn(),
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

// The card reads its messages every 30 s only while the page is visible (row 291 review), as the order card does.
let mockPageVisible = true
jest.mock('../../../hooks/usePageVisible', () => ({ usePageVisible: () => mockPageVisible }))

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const mockUseCreateSecret = useCreatePartnerWebhookSecretMutation as jest.Mock
const mockUseMessages = useGetPartnerWebhookMessagesQuery as jest.Mock
const mockUseResend = useResendPartnerWebhookMessageMutation as jest.Mock

const mockCreateSecret = jest.fn()
const mockCreateReset = jest.fn()
const mockResend = jest.fn()

const en = (date: Date) => formatDateTime(date, 'en')

const SECRET = 'whsec_fresh_signing_secret_0079'

// The accessible name of the first given up message's Send again (row 291 review: each button names its message).
const SEND_AGAIN_2 = 'Send message #2 of order abc123 again'

const basePartner: PartnerAdminDto = {
  id: 'partner-volos-1',
  name: 'Nosh Volos',
  phoneNumber: '+302421012345',
  logo: null,
  webhookUrl: 'https://nosh.example/hook',
  webhookSigning: 'UNSIGNED',
  webhookSecretCreatedAt: null,
  webhookPreviousSecretUntil: null,
  usualPrepMinutes: 15,
  userId: 'user-volos-1',
  email: 'nosh@volos.gr',
  apiKeyCreatedAt: null,
  pickupAddress: null,
  createdAt: new Date('2026-11-01T10:00:00.000Z'),
  updatedAt: new Date('2026-11-01T10:00:00.000Z'),
  availability: undefined,
}

const givenUpMessage = (overrides: Partial<PartnerWebhookMessageAdminDto> = {}): PartnerWebhookMessageAdminDto => ({
  id: 'msg-1',
  deliveryId: 'delivery-cuid-00abc123',
  sequence: 2,
  eventType: 'ACCEPTED',
  oldStatus: 'CONFIRMED',
  newStatus: 'ACCEPTED',
  status: 'GIVEN_UP',
  tries: 5,
  lastAnswer: 'HTTP 500',
  occurredAt: new Date('2026-12-16T09:00:00.000Z'),
  deliveredAt: null,
  // 09:17:30 UTC is 11:17 in Athens in winter.
  givenUpAt: new Date('2026-12-16T09:17:30.000Z'),
  resentAt: null,
  ...overrides,
})

const messagesBlock = (overrides: Partial<PartnerWebhookMessagesAdminDto> = {}): PartnerWebhookMessagesAdminDto => ({
  lastDeliveredAt: new Date('2026-12-17T08:05:00.000Z'),
  waitingCount: 3,
  givenUpCount: 1,
  givenUp: [givenUpMessage()],
  ...overrides,
})

function givenMessages(data: PartnerWebhookMessagesAdminDto | undefined, isError = false) {
  mockUseMessages.mockReturnValue({ currentData: data, data, isLoading: !data && !isError, isError })
}

function renderCard(partner: PartnerAdminDto = basePartner, language: 'en' | 'el' = 'en') {
  if (language === 'en') return render(<PartnerWebhookCard partner={partner} />)
  return render(
    <I18nextProvider i18n={createI18n('el')}>
      <PartnerWebhookCard partner={partner} />
    </I18nextProvider>
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPageVisible = true
  mockCreateSecret.mockReturnValue({
    unwrap: () =>
      Promise.resolve({ secret: SECRET, createdAt: new Date('2026-12-17T10:00:00.000Z'), previousValidUntil: null }),
    reset: mockCreateReset,
  })
  mockResend.mockReturnValue({ unwrap: () => Promise.resolve(givenUpMessage({ status: 'WAITING', tries: 0 })) })
  mockUseCreateSecret.mockReturnValue([mockCreateSecret, { isLoading: false }])
  mockUseResend.mockReturnValue([mockResend, { isLoading: false }])
  givenMessages(messagesBlock())
})

describe('PartnerWebhookCard: signing wording (AC-9, AC-11)', () => {
  it('asks for this restaurant\'s messages by its id', () => {
    renderCard()
    expect(mockUseMessages).toHaveBeenCalledWith({ id: 'partner-volos-1' }, { refetchOnFocus: true, pollingInterval: 30_000 })
    expect(screen.getByRole('heading', { name: 'Messages to its own system' })).toBeInTheDocument()
  })

  it('SIGNED: says the messages are signed and when the secret was made (Athens time)', () => {
    const made = new Date('2026-12-10T12:30:00.000Z')
    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: made })
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent(`Messages are signed. Secret made ${en(made)}.`)
    // 12:30 UTC is 14:30 in Athens in December.
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent('10/12/2026, 14:30')
  })

  it('UNSIGNED: says the messages are not signed', () => {
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' })
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent(
      'Messages are not signed. Make a secret to sign them.'
    )
  })

  it('UNAVAILABLE: says signing is unavailable, and New secret is disabled (AC-9)', () => {
    renderCard({ ...basePartner, webhookSigning: 'UNAVAILABLE', webhookSecretCreatedAt: new Date('2026-12-10T12:30:00Z') })
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent(
      "Messages can't be signed: the server's WEBHOOK_SECRET_KEY is missing or wrong."
    )
    expect(screen.getByTestId('webhook-signing')).not.toHaveTextContent('signed. Secret made')
    expect(screen.getByRole('button', { name: 'New secret' })).toBeDisabled()
  })

  it('UNAVAILABLE in Greek', () => {
    renderCard({ ...basePartner, webhookSigning: 'UNAVAILABLE' }, 'el')
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent(
      'Τα μηνύματα δεν μπορούν να υπογραφούν: το κλειδί WEBHOOK_SECRET_KEY του διακομιστή λείπει ή είναι λάθος.'
    )
  })

  it('no address: says to add one in Edit details, and New secret is disabled', () => {
    renderCard({ ...basePartner, webhookUrl: null, webhookSigning: null })
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent(
      "No webhook address. Add one in Edit details to send status updates to the restaurant's own system."
    )
    expect(screen.getByRole('button', { name: 'New secret' })).toBeDisabled()
  })

  it('says until when the previous secret still signs, and nothing about it when there is none', () => {
    const until = new Date('2026-12-18T10:00:00.000Z')
    const { unmount } = renderCard({
      ...basePartner,
      webhookSigning: 'SIGNED',
      webhookSecretCreatedAt: new Date('2026-12-17T10:00:00.000Z'),
      webhookPreviousSecretUntil: until,
    })
    expect(screen.getByText(`The previous secret still signs until ${en(until)}.`)).toBeInTheDocument()
    unmount()

    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: new Date('2026-12-17T10:00:00Z') })
    expect(screen.queryByText(/previous secret still signs/)).toBeNull()
  })

  it.each([
    ['en' as const, /previous secret still signs/i],
    ['el' as const, /προηγούμενο μυστικό υπογράφει/i],
  ])(
    '%s: UNAVAILABLE with a previous secret still inside its 24 hours does NOT say the previous secret still signs (AC-9)',
    (language, previousPattern) => {
      renderCard(
        {
          ...basePartner,
          webhookSigning: 'UNAVAILABLE',
          webhookSecretCreatedAt: new Date('2026-12-17T10:00:00.000Z'),
          webhookPreviousSecretUntil: new Date('2026-12-18T10:00:00.000Z'),
        },
        language
      )
      expect(screen.queryByText(previousPattern)).toBeNull()
    }
  )

  it.each([
    ['UNSIGNED', { webhookSigning: 'UNSIGNED' as const }],
    ['no address', { webhookUrl: null, webhookSigning: null }],
  ])('%s with a previous secret date does not say the previous secret still signs', (_label, change) => {
    renderCard({
      ...basePartner,
      ...change,
      webhookPreviousSecretUntil: new Date('2026-12-18T10:00:00.000Z'),
    })
    expect(screen.queryByText(/previous secret still signs/i)).toBeNull()
  })
})

describe('PartnerWebhookCard: figures and given up messages (AC-11)', () => {
  it('shows the last time its system received one and how many wait', () => {
    renderCard()
    const figures = screen.getByTestId('webhook-figures')
    expect(figures).toHaveTextContent(`Last received by its system ${en(new Date('2026-12-17T08:05:00.000Z'))}.`)
    expect(figures).toHaveTextContent('3 waiting.')
  })

  it('says none were received when there is no last delivered time, and 0 waiting', () => {
    givenMessages(messagesBlock({ lastDeliveredAt: null, waitingCount: 0 }))
    renderCard()
    const figures = screen.getByTestId('webhook-figures')
    expect(figures).toHaveTextContent('None received by its system in the last 7 days.')
    expect(figures).toHaveTextContent('0 waiting.')
  })

  it('lists each given up message with its order link, event, sequence, time given up, last answer and Send again', () => {
    const second = givenUpMessage({
      id: 'msg-2',
      deliveryId: 'delivery-cuid-00zzz999',
      sequence: 4,
      eventType: 'PICKED_UP',
      lastAnswer: 'no answer in 5 s',
      givenUpAt: new Date('2026-12-15T21:30:00.000Z'),
    })
    givenMessages(messagesBlock({ givenUpCount: 2, givenUp: [givenUpMessage(), second] }))
    renderCard()

    expect(screen.getByText('2 given up in the last 7 days.')).toBeInTheDocument()
    const items = within(screen.getByTestId('webhook-given-up')).getAllByRole('listitem')
    expect(items).toHaveLength(2)

    const first = items[0] as HTMLElement
    const link = within(first).getByRole('link', { name: 'abc123' })
    expect(link).toHaveAttribute('href', '/deliveries/delivery-cuid-00abc123')
    expect(first).toHaveTextContent('#2 Accepted')
    expect(first).toHaveTextContent(`Given up ${en(new Date('2026-12-16T09:17:30.000Z'))}.`)
    expect(first).toHaveTextContent('Last answer: HTTP 500.')
    expect(within(first).getByRole('button', { name: SEND_AGAIN_2 })).toBeEnabled()
    expect(within(first).getByRole('button', { name: SEND_AGAIN_2 })).toHaveTextContent('Send again')

    const other = items[1] as HTMLElement
    expect(within(other).getByRole('link', { name: 'zzz999' })).toHaveAttribute(
      'href',
      '/deliveries/delivery-cuid-00zzz999'
    )
    expect(other).toHaveTextContent('#4 Picked up')
    expect(other).toHaveTextContent('Last answer: no answer in 5 s.')
    expect(within(other).getByRole('button', { name: 'Send message #4 of order zzz999 again' })).toBeInTheDocument()
  })

  it('says none were given up when the count is 0, with no list and no Send again', () => {
    givenMessages(messagesBlock({ givenUpCount: 0, givenUp: [] }))
    renderCard()
    expect(screen.getByText('None given up in the last 7 days.')).toBeInTheDocument()
    expect(screen.queryByTestId('webhook-given-up')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Send message #/ })).toBeNull()
    expect(screen.queryByText('Send again')).toBeNull()
  })

  it('with more than 100 given up, says the count and that the newest 100 are shown', () => {
    const hundred = Array.from({ length: 100 }, (_, i) =>
      givenUpMessage({ id: `msg-${i}`, deliveryId: `delivery-${String(i).padStart(6, '0')}`, sequence: 1 })
    )
    givenMessages(messagesBlock({ givenUpCount: 137, givenUp: hundred }))
    renderCard()
    expect(screen.getByText('137 given up in the last 7 days. The newest 100 are shown.')).toBeInTheDocument()
    expect(within(screen.getByTestId('webhook-given-up')).getAllByRole('listitem')).toHaveLength(100)
  })

  it('with exactly 100 given up, does not say only the newest are shown', () => {
    const hundred = Array.from({ length: 100 }, (_, i) => givenUpMessage({ id: `msg-${i}` }))
    givenMessages(messagesBlock({ givenUpCount: 100, givenUp: hundred }))
    renderCard()
    expect(screen.getByText('100 given up in the last 7 days.')).toBeInTheDocument()
    expect(screen.queryByText(/newest 100/)).toBeNull()
  })

  it('says the messages could not load on an error, and Loading while they load', () => {
    givenMessages(undefined, true)
    const { unmount } = renderCard()
    expect(screen.getByText('Could not load the messages.')).toBeInTheDocument()
    unmount()

    givenMessages(undefined)
    renderCard()
    expect(screen.getByText('Loading…')).toBeInTheDocument()
  })

  it('says it all in Greek', () => {
    givenMessages(messagesBlock({ givenUpCount: 2, givenUp: [givenUpMessage()] }))
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' }, 'el')
    expect(screen.getByRole('heading', { name: 'Μηνύματα στο δικό του σύστημα' })).toBeInTheDocument()
    expect(screen.getByTestId('webhook-figures')).toHaveTextContent('3 σε αναμονή.')
    expect(screen.getByText('2 εγκαταλείφθηκαν τις τελευταίες 7 ημέρες.')).toBeInTheDocument()
    const item = within(screen.getByTestId('webhook-given-up')).getAllByRole('listitem')[0] as HTMLElement
    expect(item).toHaveTextContent('#2 Έγινε αποδοχή')
    expect(item).toHaveTextContent('Τελευταία απάντηση: HTTP 500.')
    expect(
      within(item).getByRole('button', { name: 'Αποστολή ξανά του μηνύματος #2 της παραγγελίας abc123' })
    ).toHaveTextContent('Αποστολή ξανά')
  })
})

describe('PartnerWebhookCard: Send again (AC-13)', () => {
  it('calls the resend route for that message of this restaurant, then says it will be sent again', async () => {
    const second = givenUpMessage({ id: 'msg-2', sequence: 4 })
    givenMessages(messagesBlock({ givenUpCount: 2, givenUp: [givenUpMessage(), second] }))
    renderCard()

    const items = within(screen.getByTestId('webhook-given-up')).getAllByRole('listitem')
    fireEvent.click(within(items[1] as HTMLElement).getByRole('button', { name: 'Send message #4 of order abc123 again' }))

    expect(mockResend).toHaveBeenCalledTimes(1)
    expect(mockResend).toHaveBeenCalledWith({ id: 'partner-volos-1', messageId: 'msg-2' })
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: 'Message #4 will be sent again.' }))
  })

  it.each([
    [404, 'WEBHOOK_MESSAGE_NOT_FOUND', 'This message does not exist.'],
    [409, 'WEBHOOK_MESSAGE_NOT_GIVEN_UP', 'Only a message that was given up can be sent again.'],
  ])('a %i answer shows its error, never the success', async (statusCode, code, sentence) => {
    mockResend.mockReturnValue({ unwrap: () => Promise.reject({ statusCode, code, message: 'raw server text' }) })
    renderCard()

    fireEvent.click(screen.getByRole('button', { name: SEND_AGAIN_2 }))

    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: sentence, variant: 'destructive' }))
    expect(mockToast).toHaveBeenCalledTimes(1)
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('will be sent again') }))
  })

  it('an answer with no code of ours shows the card\'s own failure sentence', async () => {
    mockResend.mockReturnValue({ unwrap: () => Promise.reject({ status: 'FETCH_ERROR' }) })
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: SEND_AGAIN_2 }))
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith({ title: 'Could not send the message again.', variant: 'destructive' })
    )
  })

  it('disables Send again while a resend runs', () => {
    mockUseResend.mockReturnValue([mockResend, { isLoading: true }])
    renderCard()
    expect(screen.getByRole('button', { name: SEND_AGAIN_2 })).toBeDisabled()
  })

  it.each([
    ['en' as const, 'Last answer: no address.', 'Send again'],
    ['el' as const, 'Τελευταία απάντηση: no address.', 'Αποστολή ξανά'],
  ])(
    '%s: with no webhook address, lists given up messages with no Send again button (AC-6, AC-11)',
    (language, expectedAnswer, sendAgainText) => {
      givenMessages(messagesBlock({ givenUpCount: 1, givenUp: [givenUpMessage({ lastAnswer: 'no address' })] }))
      renderCard({ ...basePartner, webhookUrl: null, webhookSigning: null }, language)

      const list = screen.getByTestId('webhook-given-up')
      const items = within(list).getAllByRole('listitem')
      expect(items).toHaveLength(1)
      expect(items[0]).toHaveTextContent(expectedAnswer)
      expect(within(list).queryAllByRole('button')).toHaveLength(0)
      expect(screen.queryByText(sendAgainText)).toBeNull()
    }
  )

  it('with a webhook address, given up messages keep their Send again button', () => {
    renderCard({ ...basePartner, webhookUrl: 'https://nosh.example/hook', webhookSigning: 'SIGNED' })
    const list = screen.getByTestId('webhook-given-up')
    expect(within(list).getByRole('button', { name: SEND_AGAIN_2 })).toBeEnabled()
  })
})

describe('PartnerWebhookCard: New secret, shown once (AC-8, AC-9)', () => {
  it('UNSIGNED: makes a secret at once, shows it once with Copy and Done, resets the request, and only Done closes', async () => {
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' })

    fireEvent.click(screen.getByRole('button', { name: 'New secret' }))
    expect(mockCreateSecret).toHaveBeenCalledTimes(1)
    expect(mockCreateSecret).toHaveBeenCalledWith({ id: 'partner-volos-1' })

    expect(await screen.findByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()
    expect(mockCreateReset).toHaveBeenCalledTimes(1)
    expect(screen.getByText('For Nosh Volos.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'New signing secret' })).toHaveValue(SECRET)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByText(/This secret will not be shown again/)).toBeInTheDocument()

    // No X, and neither Escape nor a click outside closes it.
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })
    expect(screen.getByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.getByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
  })

  it('Copy writes the secret to the clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true })
    try {
      renderCard()
      fireEvent.click(screen.getByRole('button', { name: 'New secret' }))
      await screen.findByRole('heading', { name: 'New signing secret' })
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      await screen.findByRole('button', { name: 'Copied' })
      expect(writeText).toHaveBeenCalledWith(SECRET)
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original)
      else delete (navigator as any).clipboard
    }
  })

  it.each([
    [
      'en' as const,
      'New secret',
      'New signing secret',
      'Copy',
      'Could not copy. Select the text instead.',
      /\bkey\b/i,
    ],
    [
      'el' as const,
      'Νέο μυστικό',
      'Νέο μυστικό υπογραφής',
      'Αντιγραφή',
      'Η αντιγραφή απέτυχε. Επιλέξτε το κείμενο με το χέρι.',
      /κλειδί/i,
    ],
  ])(
    '%s: when copying the secret fails, tells the admin to select the text, never the key',
    async (language, newSecretLabel, heading, copyLabel, expected, forbidden) => {
      const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: jest.fn().mockRejectedValue(new Error('Permission denied')) },
        configurable: true,
        writable: true,
      })
      try {
        renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' }, language)
        fireEvent.click(screen.getByRole('button', { name: newSecretLabel }))
        await screen.findByRole('heading', { name: heading })

        fireEvent.click(screen.getByRole('button', { name: copyLabel }))

        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(expected))
        expect(screen.getByRole('status').textContent).not.toMatch(forbidden)
      } finally {
        if (original) Object.defineProperty(navigator, 'clipboard', original)
        else delete (navigator as any).clipboard
      }
    }
  )

  it('SIGNED: asks for confirmation first, makes nothing on Cancel, and makes one on confirm', async () => {
    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: new Date('2026-12-01T10:00:00Z') })

    fireEvent.click(screen.getByRole('button', { name: 'New secret' }))
    expect(mockCreateSecret).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Replace the signing secret?' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'The current secret of Nosh Volos keeps signing for 24 hours, so their system can switch. Give the new one to whoever runs it.'
      )
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mockCreateSecret).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'New secret' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make a new secret' }))
    expect(mockCreateSecret).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { name: 'New signing secret' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'New signing secret' })).toHaveValue(SECRET)
    expect(mockCreateReset).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('UNSIGNED: a 503 WEBHOOK_SIGNING_UNAVAILABLE answer shows its translated message, and still resets the request (AC-9)', async () => {
    mockCreateSecret.mockReturnValue({
      unwrap: () =>
        Promise.reject({ statusCode: 503, code: 'WEBHOOK_SIGNING_UNAVAILABLE', message: 'Service Unavailable' }),
      reset: mockCreateReset,
    })
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' })

    fireEvent.click(screen.getByRole('button', { name: 'New secret' }))

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith({
        title: "Messages can't be signed: the server's WEBHOOK_SECRET_KEY is missing or wrong.",
        variant: 'destructive',
      })
    )
    expect(mockCreateReset).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'New signing secret' })).toBeNull()
  })

  it('SIGNED: a 503 after confirming shows the translated message inside the dialog', async () => {
    mockCreateSecret.mockReturnValue({
      unwrap: () =>
        Promise.reject({ statusCode: 503, code: 'WEBHOOK_SIGNING_UNAVAILABLE', message: 'Service Unavailable' }),
      reset: mockCreateReset,
    })
    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: new Date('2026-12-01T10:00:00Z') })

    fireEvent.click(screen.getByRole('button', { name: 'New secret' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make a new secret' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Messages can't be signed: the server's WEBHOOK_SECRET_KEY is missing or wrong."
    )
    expect(screen.queryByText('Service Unavailable')).toBeNull()
    expect(mockCreateReset).toHaveBeenCalledTimes(1)
  })

  it('the 503 message in Greek', async () => {
    mockCreateSecret.mockReturnValue({
      unwrap: () =>
        Promise.reject({ statusCode: 503, code: 'WEBHOOK_SIGNING_UNAVAILABLE', message: 'Service Unavailable' }),
      reset: mockCreateReset,
    })
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' }, 'el')
    fireEvent.click(screen.getByRole('button', { name: 'Νέο μυστικό' }))
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Τα μηνύματα δεν μπορούν να υπογραφούν: το κλειδί WEBHOOK_SECRET_KEY του διακομιστή λείπει ή είναι λάθος.',
        variant: 'destructive',
      })
    )
  })
})

// Row 291 review fixes (17 Dec): polling, a name for each Send again, why New secret is off, the signing sentence
// without a guessed reason, and "received" in place of "delivered".
describe('PartnerWebhookCard: row 291 review fixes', () => {
  it('reads its messages again every 30 s while the page is visible, and does not poll while it is hidden', () => {
    const { unmount } = renderCard()
    expect(mockUseMessages).toHaveBeenLastCalledWith({ id: 'partner-volos-1' }, { refetchOnFocus: true, pollingInterval: 30_000 })
    unmount()

    mockPageVisible = false
    renderCard()
    expect(mockUseMessages).toHaveBeenLastCalledWith({ id: 'partner-volos-1' }, { refetchOnFocus: true, pollingInterval: 0 })
  })

  it('gives each Send again a name with its sequence and order, so two given up messages have two names', () => {
    const second = givenUpMessage({ id: 'msg-2', deliveryId: 'delivery-cuid-00zzz999', sequence: 7 })
    givenMessages(messagesBlock({ givenUpCount: 2, givenUp: [givenUpMessage(), second] }))
    renderCard()

    const buttons = within(screen.getByTestId('webhook-given-up')).getAllByRole('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toHaveAccessibleName('Send message #2 of order abc123 again')
    expect(buttons[1]).toHaveAccessibleName('Send message #7 of order zzz999 again')
    // The words on screen stay short; only the name says which message.
    expect(buttons[0]).toHaveTextContent('Send again')
    expect(buttons[1]).toHaveTextContent('Send again')
  })

  it('names each Send again in Greek', () => {
    const second = givenUpMessage({ id: 'msg-2', deliveryId: 'delivery-cuid-00zzz999', sequence: 7 })
    givenMessages(messagesBlock({ givenUpCount: 2, givenUp: [givenUpMessage(), second] }))
    renderCard(basePartner, 'el')

    const buttons = within(screen.getByTestId('webhook-given-up')).getAllByRole('button')
    expect(buttons[0]).toHaveAccessibleName('Αποστολή ξανά του μηνύματος #2 της παραγγελίας abc123')
    expect(buttons[1]).toHaveAccessibleName('Αποστολή ξανά του μηνύματος #7 της παραγγελίας zzz999')
  })

  it.each([
    [
      'no address',
      { webhookUrl: null, webhookSigning: null },
      "No webhook address. Add one in Edit details to send status updates to the restaurant's own system.",
    ],
    [
      'signing unavailable',
      { webhookSigning: 'UNAVAILABLE' as const },
      "Messages can't be signed: the server's WEBHOOK_SECRET_KEY is missing or wrong.",
    ],
  ])('a disabled New secret (%s) is described by the card\'s signing sentence', (_case, change, sentence) => {
    renderCard({ ...basePartner, ...change })
    const button = screen.getByRole('button', { name: 'New secret' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-describedby', screen.getByTestId('webhook-signing').id)
    expect(screen.getByTestId('webhook-signing').id).not.toBe('')
    expect(button).toHaveAccessibleDescription(sentence)
  })

  it('an enabled New secret has no description pointing at the signing sentence', () => {
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' })
    const button = screen.getByRole('button', { name: 'New secret' })
    expect(button).toBeEnabled()
    expect(button).not.toHaveAttribute('aria-describedby')

    cleanup()
    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: new Date('2026-12-10T12:30:00Z') })
    expect(screen.getByRole('button', { name: 'New secret' })).not.toHaveAttribute('aria-describedby')
  })

  it('UNSIGNED says only that messages are not signed and how to sign them, with no reason, in both languages', () => {
    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' })
    expect(screen.getByTestId('webhook-signing').textContent).toBe('Messages are not signed. Make a secret to sign them.')
    cleanup()

    renderCard({ ...basePartner, webhookSigning: 'UNSIGNED' }, 'el')
    expect(screen.getByTestId('webhook-signing').textContent).toBe(
      'Τα μηνύματα δεν υπογράφονται. Φτιάξτε ένα μυστικό για να υπογράφονται.'
    )
  })

  it('SIGNED with no secret date says "Messages are signed.", never that they are not, in both languages', () => {
    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: null })
    expect(screen.getByTestId('webhook-signing').textContent).toBe('Messages are signed.')
    cleanup()

    renderCard({ ...basePartner, webhookSigning: 'SIGNED', webhookSecretCreatedAt: null }, 'el')
    expect(screen.getByTestId('webhook-signing').textContent).toBe('Τα μηνύματα υπογράφονται.')
  })

  it('says the last time its system received one, and that none were received, in Greek', () => {
    const last = new Date('2026-12-17T08:05:00.000Z')
    renderCard(basePartner, 'el')
    expect(screen.getByTestId('webhook-figures')).toHaveTextContent(
      `Τελευταία λήψη από το σύστημά του: ${formatDateTime(last, 'el')}.`
    )
    expect(screen.getByTestId('webhook-figures')).not.toHaveTextContent('παραδόθηκε')
    cleanup()

    givenMessages(messagesBlock({ lastDeliveredAt: null }))
    renderCard(basePartner, 'el')
    expect(screen.getByTestId('webhook-figures')).toHaveTextContent(
      'Καμία λήψη από το σύστημά του τις τελευταίες 7 ημέρες.'
    )
  })

  it('never says "delivered" about a message in English', () => {
    renderCard()
    expect(screen.getByTestId('webhook-figures').textContent).not.toMatch(/deliver/i)
    cleanup()
    givenMessages(messagesBlock({ lastDeliveredAt: null }))
    renderCard()
    expect(screen.getByTestId('webhook-figures').textContent).not.toMatch(/deliver/i)
  })
})

// The real store: what reaches Redux, and what refreshes after Send again.
function setupTestStore() {
  return configureStore({
    reducer: {
      [partnersApi.reducerPath]: partnersApi.reducer,
      [authSlice.name]: authSlice.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(partnersApi.middleware),
    preloadedState: { auth: { accessToken: 'admin-token' } },
  })
}

describe('PartnerWebhookCard with a real Redux store (AC-8, AC-13)', () => {
  beforeEach(() => {
    mockUseCreateSecret.mockImplementation(actualPartnersApi.useCreatePartnerWebhookSecretMutation)
    mockUseMessages.mockImplementation(actualPartnersApi.useGetPartnerWebhookMessagesQuery)
    mockUseResend.mockImplementation(actualPartnersApi.useResendPartnerWebhookMessageMutation)
  })

  it('the new secret never stays in the Redux store', async () => {
    const store = setupTestStore()
    const sdkCreate = jest.fn().mockResolvedValue({
      secret: 'whsec_real_store_secret_must_not_stay',
      createdAt: new Date('2026-12-17T10:00:00.000Z'),
      previousValidUntil: null,
    })
    mockPrepareAdminSdk.mockReturnValue({
      partners: () => ({
        createPartnerWebhookSecret: sdkCreate,
        getPartnerWebhookMessages: jest.fn().mockResolvedValue(messagesBlock()),
      }),
    })

    render(
      <Provider store={store}>
        <PartnerWebhookCard partner={{ ...basePartner, webhookSigning: 'UNSIGNED' }} />
      </Provider>
    )
    await screen.findByTestId('webhook-figures')

    fireEvent.click(screen.getByRole('button', { name: 'New secret' }))
    expect(await screen.findByRole('textbox', { name: 'New signing secret' })).toHaveValue(
      'whsec_real_store_secret_must_not_stay'
    )
    expect(sdkCreate).toHaveBeenCalledWith({ id: 'partner-volos-1' })

    expect(JSON.stringify((store.getState() as any).api)).not.toContain('whsec_real_store_secret_must_not_stay')
  })

  it('Send again calls the resend route and reads the restaurant\'s messages again', async () => {
    const store = setupTestStore()
    const sdkMessages = jest
      .fn()
      .mockResolvedValueOnce(messagesBlock())
      .mockResolvedValue(messagesBlock({ givenUpCount: 0, givenUp: [], waitingCount: 4 }))
    const sdkResend = jest.fn().mockResolvedValue(givenUpMessage({ status: 'WAITING', tries: 0 }))
    mockPrepareAdminSdk.mockReturnValue({
      partners: () => ({ getPartnerWebhookMessages: sdkMessages, resendPartnerWebhookMessage: sdkResend }),
    })

    render(
      <Provider store={store}>
        <PartnerWebhookCard partner={basePartner} />
      </Provider>
    )
    fireEvent.click(await screen.findByRole('button', { name: SEND_AGAIN_2 }))

    await waitFor(() => expect(sdkResend).toHaveBeenCalledWith({ id: 'partner-volos-1', messageId: 'msg-1' }))
    await waitFor(() => expect(sdkMessages).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('None given up in the last 7 days.')).toBeInTheDocument()
    expect(screen.getByTestId('webhook-figures')).toHaveTextContent('4 waiting.')
  })
})

// Spec 0079 AC-8 and spec 0078 AC-19: a restaurant whose name was erased gets no new secret, so the card offers no
// New secret button while keeping the card, its first sentence and its figures. Any other restaurant keeps the button.
describe('PartnerWebhookCard: erased restaurant (AC-8, spec 0078 AC-19)', () => {
  const ERASED_AT = new Date('2026-12-10T02:40:00.000Z')

  it.each([
    [
      'en' as const,
      'Messages to its own system',
      'No webhook address.',
      /Edit details/i,
      '3 waiting.',
      'New secret',
    ],
    [
      'el' as const,
      'Μηνύματα στο δικό του σύστημα',
      'Δεν υπάρχει διεύθυνση webhook.',
      /Επεξεργασία στοιχείων/i,
      '3 σε αναμονή.',
      'Νέο μυστικό',
    ],
  ])(
    '%s: with its name erased (personalErasedAt set), says only no webhook address, offers no New secret or Send again, and keeps the card and figures',
    (language, heading, noAddressErased, editDetailsPattern, waiting, buttonName) => {
      renderCard(
        {
          ...basePartner,
          name: 'Πρώην κατάστημα',
          email: null,
          webhookUrl: null,
          webhookSigning: null,
          personalErasedAt: ERASED_AT,
        },
        language
      )

      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
      const signing = screen.getByTestId('webhook-signing')
      expect(signing.textContent).toBe(noAddressErased)
      expect(signing.textContent).not.toMatch(editDetailsPattern)
      expect(screen.getByTestId('webhook-figures')).toHaveTextContent(waiting)
      expect(screen.queryByRole('button', { name: buttonName })).toBeNull()
      // Given up messages stay listed, without a Send again button.
      const list = screen.getByTestId('webhook-given-up')
      expect(within(list).getAllByRole('listitem')).toHaveLength(1)
      expect(within(list).queryAllByRole('button')).toHaveLength(0)
    }
  )

  it.each([
    [
      'en' as const,
      "No webhook address. Add one in Edit details to send status updates to the restaurant's own system.",
    ],
    [
      'el' as const,
      'Δεν υπάρχει διεύθυνση webhook. Προσθέστε μία στην Επεξεργασία στοιχείων για να στέλνονται οι αλλαγές στο σύστημα του καταστήματος.',
    ],
  ])(
    '%s: a non-erased restaurant with no address (including login-only erased) keeps the longer Edit details sentence',
    (language, longSentence) => {
      const { unmount } = renderCard({ ...basePartner, webhookUrl: null, webhookSigning: null, personalErasedAt: null }, language)
      expect(screen.getByTestId('webhook-signing').textContent).toBe(longSentence)
      unmount()

      renderCard(
        { ...basePartner, email: null, webhookUrl: null, webhookSigning: null, personalErasedAt: null },
        language
      )
      expect(screen.getByTestId('webhook-signing').textContent).toBe(longSentence)
    }
  )

  it('with personalErasedAt set, offers no New secret button even if it still has an email and webhook address', () => {
    // Shared admin logins keep their email after erasure; personalErasedAt alone decides whether the name was erased.
    renderCard({
      ...basePartner,
      name: 'Πρώην κατάστημα',
      email: 'admin@coop.gr',
      webhookUrl: 'https://nosh.example/hook',
      webhookSigning: 'UNSIGNED',
      personalErasedAt: ERASED_AT,
    })

    expect(screen.getByRole('heading', { name: 'Messages to its own system' })).toBeInTheDocument()
    expect(screen.getByTestId('webhook-signing')).toHaveTextContent(
      'Messages are not signed. Make a secret to sign them.'
    )
    expect(screen.getByTestId('webhook-figures')).toHaveTextContent('3 waiting.')
    expect(screen.queryByRole('button', { name: 'New secret' })).toBeNull()
  })

  it.each([
    ['en' as const, 'New secret'],
    ['el' as const, 'Νέο μυστικό'],
  ])(
    '%s: with only its login erased (email null, personalErasedAt null), keeps the New secret button and it still works',
    async (language, buttonName) => {
      renderCard(
        {
          ...basePartner,
          userId: 'user-volos-1',
          email: null,
          personalErasedAt: null,
          webhookUrl: 'https://nosh.example/hook',
          webhookSigning: 'UNSIGNED',
        },
        language
      )

      const button = screen.getByRole('button', { name: buttonName })
      expect(button).toBeEnabled()
      fireEvent.click(button)
      expect(mockCreateSecret).toHaveBeenCalledWith({ id: 'partner-volos-1' })
      expect(await screen.findByDisplayValue(SECRET)).toBeInTheDocument()
    }
  )

  it('with only its login erased and no webhook address, still shows New secret (disabled as before)', () => {
    renderCard({
      ...basePartner,
      userId: 'user-volos-1',
      email: null,
      personalErasedAt: null,
      webhookUrl: null,
      webhookSigning: null,
    })

    expect(screen.getByRole('button', { name: 'New secret' })).toBeDisabled()
  })

  it('for a disabled restaurant whose name was not erased, keeps New secret and it still works', async () => {
    renderCard({
      ...basePartner,
      personalErasedAt: null,
      webhookUrl: 'https://nosh.example/hook',
      webhookSigning: 'UNSIGNED',
      availability: {
        busyExtraMinutes: null,
        pausedUntil: null,
        disabledAt: new Date('2026-12-01T09:00:00.000Z'),
        disabledReason: 'Closed for renovation',
        acceptingOrders: false,
        notAcceptingReason: 'The co-op has disabled this restaurant.',
        notAcceptingCode: null,
        notAcceptingParams: null,
      },
    })

    const button = screen.getByRole('button', { name: 'New secret' })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(mockCreateSecret).toHaveBeenCalledWith({ id: 'partner-volos-1' })
    expect(await screen.findByDisplayValue(SECRET)).toBeInTheDocument()
  })

  it('with no login at all, or only the erased placeholder name without personalErasedAt, keeps New secret', () => {
    const { unmount } = renderCard({
      ...basePartner,
      userId: null,
      email: null,
      personalErasedAt: null,
    })
    expect(screen.getByRole('button', { name: 'New secret' })).toBeEnabled()
    unmount()

    // Anyone could type «Πρώην κατάστημα»; only personalErasedAt marks an erased restaurant.
    renderCard({
      ...basePartner,
      name: 'Πρώην κατάστημα',
      personalErasedAt: undefined,
    })
    expect(screen.getByRole('button', { name: 'New secret' })).toBeEnabled()
  })

  it.each([
    [
      'en' as const,
      'New secret',
      "This restaurant's details were erased, so it can't be enabled or changed. Create a new one.",
    ],
    [
      'el' as const,
      'Νέο μυστικό',
      'Τα στοιχεία του καταστήματος διαγράφηκαν, οπότε δεν ενεργοποιείται ούτε αλλάζει. Φτιάξτε νέο.',
    ],
  ])(
    '%s: a stale page that gets 409 RESTAURANT_ERASED shows the translated error, opens no secret panel, and resets the request',
    async (language, buttonName, sentence) => {
      mockCreateSecret.mockReturnValue({
        unwrap: () => Promise.reject({ statusCode: 409, code: 'RESTAURANT_ERASED', message: 'raw server text' }),
        reset: mockCreateReset,
      })
      renderCard({ ...basePartner, webhookSigning: 'UNSIGNED', personalErasedAt: null }, language)

      fireEvent.click(screen.getByRole('button', { name: buttonName }))

      await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: sentence, variant: 'destructive' }))
      expect(mockCreateReset).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  )
})

// Row 387: the given up list words the server's last answer by its code; anything without one stays as stored.
describe('PartnerWebhookCard: the last answer in the reader\'s language (row 387)', () => {
  const answerOf = (overrides: Partial<PartnerWebhookMessageAdminDto>, language: 'en' | 'el') => {
    mockUseCreateSecret.mockReturnValue([mockCreateSecret, { isLoading: false, reset: mockCreateReset }])
    mockUseResend.mockReturnValue([mockResend, { isLoading: false }])
    givenMessages(messagesBlock({ givenUpCount: 1, givenUp: [givenUpMessage(overrides)] }))
    renderCard(basePartner, language)
    return document.body.textContent ?? ''
  }

  it.each([
    ['WEBHOOK_NO_ADDRESS', null, 'no address'],
    ['WEBHOOK_NO_ANSWER', { seconds: 8 }, 'no answer in 8 s'],
  ] as const)('%s reads in Greek', (code, params, stored) => {
    const sentence = createI18n('el').t(`server.notice.${code}`, params ?? {})
    expect(sentence).toMatch(/[Α-Ωα-ω]/)
    if (params) expect(sentence).toContain('8')
    const text = answerOf({ lastAnswer: stored, lastAnswerCode: code, lastAnswerParams: params }, 'el')
    expect(text).toContain(sentence)
    expect(text).not.toContain(stored)
  })

  it('HTTP 500, which has no code, stays as it is', () => {
    expect(answerOf({ lastAnswer: 'HTTP 500', lastAnswerCode: null }, 'el')).toContain('HTTP 500')
  })

  it('an older server, which sends no code, keeps its stored text', () => {
    expect(answerOf({ lastAnswer: 'no answer in 5 s' }, 'el')).toContain('no answer in 5 s')
  })
})
