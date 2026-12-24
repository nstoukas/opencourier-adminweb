// Spec 0078 (AC-11): years after a rider left, their name becomes «Πρώην διανομέας» and their phone and login are gone.
// Such a rider can't be reactivated, so their page offers no Reactivate, no edit (it would write a name back), no new
// password, no message and no call, and says why. Also what deactivating erases at once.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { CourierAdminDtoFromJSON, type CourierAccountChangeAdminDto } from '@/backend-admin-sdk'
import { CourierDetails } from './CourierDetails'

const mockCourier = jest.fn()
const mockAccount = jest.fn()
const mockChanges = jest.fn()
const mockReactivate = jest.fn()
jest.mock('../../hooks/useAdminPageNavigator', () => ({
  ...jest.requireActual('../../hooks/useAdminPageNavigator'),
  useAdminPageNavigator: () => ({ goToCouriers: jest.fn(), goToDeliveryDetails: jest.fn() }),
}))
jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn() }) }))
jest.mock('../../api/couriersApi', () => ({
  useGetCourierQuery: () => ({ currentData: mockCourier(), isLoading: false, isError: false }),
  useRotateCourierPasswordMutation: () => [jest.fn(), { isLoading: false }],
  useSetCourierStatusMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/deliveriesApi', () => ({
  useGetDeliveriesQuery: () => ({ data: { data: [] }, isLoading: false, isError: false }),
  useLazyGetDeliveryQuery: () => [jest.fn(), { isFetching: false }],
  useWithdrawOfferMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/chatApi', () => ({ useOpenChatThreadMutation: () => [jest.fn(), { isLoading: false }] }))
jest.mock('../../api/courierAccountApi', () => ({
  useGetCourierAccountQuery: () => ({ data: mockAccount(), isError: false }),
  useGetCourierAccountChangesQuery: () => ({ currentData: mockChanges(), isError: false }),
  useDeactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useReactivateCourierMutation: () => [mockReactivate, { isLoading: false }],
  useEditCourierDetailsMutation: () => [jest.fn(), { isLoading: false }],
}))
// Two cards with their own tests, which ask for data this page's account part has nothing to do with.
jest.mock('../time-worked/CourierTimeWorkedCard', () => ({ CourierTimeWorkedCard: () => null }))
jest.mock('./CourierStatementsCard', () => ({ CourierStatementsCard: () => <div data-testid="statements" /> }))

type Language = 'en' | 'el'
const LEFT_AT = '2021-06-10T09:00:00.000Z'

// A rider as the server sends one, read by the SDK.
const rider = (overrides: Record<string, unknown> = {}) => ({
  id: 'c-1',
  firstName: 'Nikos',
  lastName: 'Pappas',
  phoneNumber: '+306912345678',
  status: 'OFFLINE',
  deliverySetting: 'MANUAL',
  userId: 'u-1',
  createdAt: '2019-07-15T10:00:00.000Z',
  deactivatedAt: null,
  ...overrides,
})

// An erased rider as the server sends one: `personalErasedAt` says so (decision 46.54), the fixed name does not.
const erasedRider = () =>
  rider({
    firstName: 'Πρώην διανομέας',
    lastName: '',
    phoneNumber: null,
    deactivatedAt: LEFT_AT,
    personalErasedAt: '2026-06-11T02:40:00.000Z',
  })

const change = (id: string, overrides: Partial<CourierAccountChangeAdminDto>): CourierAccountChangeAdminDto => ({
  id,
  kind: 'FIELD_EDITED',
  field: null,
  oldValue: null,
  newValue: null,
  reason: null,
  actorIsRider: false,
  actorEmail: 'anna@coop.gr',
  createdAt: '2021-06-10T09:00:00.000Z',
  ...overrides,
})

function open(json: ReturnType<typeof rider>, language: Language = 'en') {
  mockCourier.mockReturnValue(CourierAdminDtoFromJSON(json))
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CourierDetails courierId="c-1" />
    </I18nextProvider>
  )
}

// The acts on a rider who left, as each language names them.
const ACTS = {
  en: ['Reactivate', 'Edit details', 'Change password', /^Message/],
  el: ['Επανενεργοποίηση', 'Επεξεργασία στοιχείων', 'Αλλαγή κωδικού πρόσβασης', /^Μήνυμα/],
}

beforeEach(() => {
  jest.clearAllMocks()
  mockAccount.mockReturnValue({ email: null, deactivatedAt: LEFT_AT, emergencyContactName: null, emergencyContactPhone: null })
  mockChanges.mockReturnValue([])
})

describe('a rider whose personal data was erased (spec 0078, AC-11)', () => {
  it.each([
    ['en' as const, "This rider's personal data was erased. The account cannot be reactivated."],
    ['el' as const, 'Τα προσωπικά δεδομένα του διανομέα διαγράφηκαν. Ο λογαριασμός δεν ενεργοποιείται ξανά.'],
  ])('%s: no Reactivate or any other act, and one line that says why', (language, sentence) => {
    const { container } = open(erasedRider(), language)
    expect(screen.getByText(sentence)).toBeInTheDocument()
    for (const name of ACTS[language]) expect(screen.queryByRole('button', { name })).toBeNull()
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
  })

  it('keeps the page: the fixed name, when they left, and their statements', () => {
    open(erasedRider())
    expect(screen.getByRole('heading', { level: 1, name: 'Πρώην διανομέας' })).toBeInTheDocument()
    // The date is on the Account card only; an admin's Status card says just "Deactivated" (spec 0108).
    expect(screen.getAllByText(/Deactivated on .*2021/)).toHaveLength(1)
    expect(screen.getByTestId('statements')).toBeInTheDocument()
  })

  it.each(['en', 'el'] as const)('%s: a rider who only left can still come back', (language) => {
    open(rider({ deactivatedAt: LEFT_AT }), language)
    for (const name of ACTS[language]) expect(screen.getByRole('button', { name })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/personal data was erased|προσωπικά δεδομένα του διανομέα διαγράφηκαν/)
  })

  it.each([
    ['only deactivated, so nothing was erased', { deactivatedAt: LEFT_AT, personalErasedAt: null }],
    ['from an older server, which sends no date', { deactivatedAt: LEFT_AT }],
  ])('a rider merely named «Πρώην διανομέας» is not erased: %s', (_name, overrides) => {
    open(rider({ firstName: 'Πρώην διανομέας', lastName: '', ...overrides }))
    for (const name of ACTS.en) expect(screen.getByRole('button', { name })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/personal data was erased/)
  })

  it('the date alone is enough, whatever the name', () => {
    open(rider({ deactivatedAt: LEFT_AT, personalErasedAt: '2026-06-11T02:40:00.000Z' }))
    expect(screen.queryByRole('button', { name: 'Reactivate' })).toBeNull()
    expect(document.body).toHaveTextContent(/personal data was erased/)
  })

  it.each([
    ['en' as const, "This rider's details were erased, so the account can't be reactivated. Create a new one."],
    ['el' as const, 'Τα στοιχεία του διανομέα διαγράφηκαν, οπότε ο λογαριασμός δεν ενεργοποιείται ξανά. Φτιάξτε νέο.'],
  ])('%s: a page opened before the erase shows the server\'s refusal in words', async (language, sentence) => {
    mockReactivate.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 409, code: 'ACCOUNT_ERASED', message: 'the English' }),
    })
    open(rider({ deactivatedAt: LEFT_AT }), language)
    fireEvent.click(screen.getByRole('button', { name: ACTS[language][0] }))
    // Their login went with the first erase, so the window asks for a new email before it sends anything (row 297).
    fireEvent.change(screen.getByLabelText(language === 'en' ? 'New login email' : 'Νέο email σύνδεσης'), {
      target: { value: 'nikos.new@coop.gr' },
    })
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement)
    expect(await screen.findByText(sentence)).toBeInTheDocument()
  })
})

describe('what leaving erases at once (spec 0078, AC-11)', () => {
  it('a rider who left has no emergency contact line, since "None given" may be untrue; an active one has', () => {
    const { unmount } = open(rider({ deactivatedAt: LEFT_AT }))
    expect(screen.queryByText('Emergency contact')).toBeNull()
    expect(screen.queryByText('None given')).toBeNull()
    unmount()
    mockAccount.mockReturnValue({ email: 'n@coop.gr', deactivatedAt: null, emergencyContactName: null, emergencyContactPhone: null })
    open(rider())
    expect(screen.getByText('Emergency contact')).toBeInTheDocument()
    expect(screen.getByText('None given')).toBeInTheDocument()
  })

  it('the history keeps which detail changed and says its values were erased, never "empty → empty"', () => {
    mockChanges.mockReturnValue([
      change('1', { field: 'emergencyContactPhone' }),
      change('2', { field: 'phoneNumber', oldValue: '+306911111111', newValue: '+306922222222' }),
      change('3', { field: 'phoneNumber', oldValue: null, newValue: '+306933333333' }),
    ])
    open(rider({ deactivatedAt: LEFT_AT }))
    expect(screen.getAllByText(/changed \(values erased\)/)).toHaveLength(1)
    expect(document.body).toHaveTextContent('+306911111111')
    expect(document.body).toHaveTextContent('+306933333333')
  })

  it.each([
    ['en' as const, 'Deactivate', 'Their emergency contact, app settings and last position are erased at once, for good.'],
    [
      'el' as const,
      'Απενεργοποίηση',
      'Η επαφή έκτακτης ανάγκης, οι ρυθμίσεις της εφαρμογής και η τελευταία θέση του διαγράφονται αμέσως και οριστικά.',
    ],
  ])('%s: the Deactivate box says so before it is pressed', (language, button, sentence) => {
    mockAccount.mockReturnValue({ email: 'n@coop.gr', deactivatedAt: null, emergencyContactName: 'M', emergencyContactPhone: null })
    open(rider(), language)
    fireEvent.click(screen.getByRole('button', { name: button }))
    expect(screen.getByRole('dialog')).toHaveTextContent(sentence)
  })
})
