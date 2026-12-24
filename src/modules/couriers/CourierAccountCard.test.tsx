import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { CourierAccountCard, CourierAccountHistoryCard, accountChangeText, REASON_MAX } from './CourierAccountCard'
import type { CourierAccountChangeAdminDto, CourierAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { I18nextProvider } from 'react-i18next'
import { ApiError } from '@/backend-admin-sdk'
import { en } from '@/i18n/resources/en'
import { el } from '@/i18n/resources/el'

const t = createI18n('en').t

// Spec 0051 (row 108, AC-6): the Account card on a rider's page. Written from the spec's acceptance
// criteria and its cross check: the login email and emergency contact, Deactivate or Reactivate with a
// confirm that names the effects, the edit of every detail, and the account history, newest first.

const mockUseGetCourierAccountQuery = jest.fn()
const mockUseGetCourierAccountChangesQuery = jest.fn()
const mockDeactivate = jest.fn()
const mockReactivate = jest.fn()
const mockEdit = jest.fn()
let mutationLoading = false
jest.mock('../../api/courierAccountApi', () => ({
  useGetCourierAccountQuery: (args: unknown, options: unknown) => mockUseGetCourierAccountQuery(args, options),
  useGetCourierAccountChangesQuery: (args: unknown, options: unknown) =>
    mockUseGetCourierAccountChangesQuery(args, options),
  useDeactivateCourierMutation: () => [mockDeactivate, { isLoading: mutationLoading }],
  useReactivateCourierMutation: () => [mockReactivate, { isLoading: mutationLoading }],
  useEditCourierDetailsMutation: () => [mockEdit, { isLoading: mutationLoading }],
}))

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

// What a mutation trigger returns: an object whose unwrap() resolves, or rejects with the backend's error.
const succeeds = () => ({ unwrap: () => Promise.resolve(null) })
const refusesWith = (error: unknown) => {
  let err = error
  if (err && typeof err === 'object') {
    const anyErr = err as Record<string, unknown>
    const statusCode = anyErr.statusCode ?? anyErr.status ?? 409
    const message = Array.isArray(anyErr.message) ? anyErr.message.join(', ') : anyErr.message
    err = { ...anyErr, statusCode, message }
  }
  return { unwrap: () => Promise.reject(err) }
}

const courier = (overrides: Partial<CourierAdminDto> = {}): CourierAdminDto =>
  ({
    id: 'rider-1',
    firstName: 'Nikos',
    lastName: 'Pappas',
    phoneNumber: '+306912345678',
    status: 'OFFLINE',
    deliverySetting: 'MANUAL',
    userId: 'user-1',
    createdAt: new Date('2026-07-15T10:00:00.000Z'),
    deactivatedAt: null,
    ...overrides,
  } as CourierAdminDto)

const account = (overrides: Record<string, unknown> = {}) => ({
  email: 'nikos@coop.gr',
  deactivatedAt: null,
  emergencyContactName: 'Maria Pappa',
  emergencyContactPhone: '+306922222222',
  ...overrides,
})

const change = (overrides: Partial<CourierAccountChangeAdminDto>): CourierAccountChangeAdminDto => ({
  id: 'change-1',
  kind: 'FIELD_EDITED',
  field: null,
  oldValue: null,
  newValue: null,
  reason: null,
  actorIsRider: false,
  actorEmail: 'anna.admin@coop.gr',
  createdAt: '2026-11-21T10:00:00.000Z',
  ...overrides,
})

const withAccount = (data: ReturnType<typeof account> | undefined, isError = false) =>
  mockUseGetCourierAccountQuery.mockReturnValue({ data, isError, isLoading: false })
const withChanges = (data: CourierAccountChangeAdminDto[] | undefined, isError = false) =>
  mockUseGetCourierAccountChangesQuery.mockReturnValue({ data, currentData: data, isError, isLoading: false })

// Spec 0100: the account history is a card of its own, so the page's two cards are drawn together.
const renderCard = (rider: CourierAdminDto = courier()) =>
  render(
    <>
      <CourierAccountCard courier={rider} name="Nikos Pappas" />
      <CourierAccountHistoryCard courierId={rider.id} />
    </>,
  )

// Spec 0100 (AC-6): what happened is the line's title and who did it stands under it.
const says = (line: HTMLElement | undefined, what: string, who: string) => {
  expect(within(line as HTMLElement).getByText(what)).toBeInTheDocument()
  expect(within(line as HTMLElement).getByText(who)).toBeInTheDocument()
}

const reasonBox = () => screen.getByLabelText(/^Reason/) as HTMLInputElement
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } })

describe('CourierAccountCard (spec 0051, AC-6)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mutationLoading = false
    withAccount(account())
    withChanges([])
    mockDeactivate.mockReturnValue(succeeds())
    mockReactivate.mockReturnValue(succeeds())
    mockEdit.mockReturnValue(succeeds())
  })

  describe('what the card shows', () => {
    it("asks for this rider's account and account history", () => {
      renderCard(courier({ id: 'rider-42' }))

      expect(mockUseGetCourierAccountQuery.mock.calls[0][0]).toEqual({ id: 'rider-42' })
      expect(mockUseGetCourierAccountChangesQuery.mock.calls[0][0]).toEqual({ id: 'rider-42' })
    })

    it('an active rider: "Active", the login email, the emergency contact, and a Deactivate button', () => {
      const { container } = renderCard()

      expect(screen.getByRole('heading', { name: 'Account' })).toBeInTheDocument()
      expect(container).toHaveTextContent('Active')
      expect(container).not.toHaveTextContent('Deactivated')
      expect(container).toHaveTextContent('Login email')
      expect(container).toHaveTextContent('nikos@coop.gr')
      expect(container).toHaveTextContent('Emergency contact')
      expect(container).toHaveTextContent('Maria Pappa, +306922222222')
      expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Reactivate' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Edit details' })).toBeEnabled()
    })

    it('a deactivated rider: "Deactivated on" a date, and a Reactivate button in place of Deactivate', () => {
      withAccount(account({ deactivatedAt: '2026-11-21T10:00:00.000Z' }))

      const { container } = renderCard(courier({ deactivatedAt: new Date('2026-11-21T10:00:00.000Z') }))

      expect(container).toHaveTextContent(/Deactivated on .*2026/)
      expect(container).not.toHaveTextContent('Active')
      expect(screen.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    })

    it('reads the deactivation from the account when the rider record on the page is older', () => {
      withAccount(account({ deactivatedAt: '2026-11-21T10:00:00.000Z' }))

      renderCard(courier({ deactivatedAt: undefined }))

      expect(screen.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    })

    it('a deactivated rider whose account has not loaded yet still offers Reactivate, never Deactivate', () => {
      withAccount(undefined)

      const { container } = renderCard(courier({ deactivatedAt: new Date('2026-11-21T10:00:00.000Z') }))

      expect(container).toHaveTextContent('Deactivated')
      expect(screen.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    })

    it.each([
      ['a name only', { emergencyContactName: 'Maria Pappa', emergencyContactPhone: null }, 'Maria Pappa'],
      ['a phone only', { emergencyContactName: null, emergencyContactPhone: '+306922222222' }, '+306922222222'],
      ['nothing', { emergencyContactName: null, emergencyContactPhone: null }, 'None given'],
      ['empty strings', { emergencyContactName: '', emergencyContactPhone: '' }, 'None given'],
    ])('an emergency contact with %s reads plainly', (_name, contact, expected) => {
      withAccount(account(contact))

      const { container } = renderCard()

      expect(container).toHaveTextContent(expected)
      expect(container).not.toHaveTextContent('null')
      expect(container).not.toHaveTextContent('undefined')
    })

    it('a rider with no login email shows a dash, not "null"', () => {
      withAccount(account({ email: null }))

      const { container } = renderCard()

      expect(container).toHaveTextContent('Login email')
      expect(container).not.toHaveTextContent('null')
    })

    it('says so in words when the account cannot be loaded, and Edit details stays off', () => {
      withAccount(undefined, true)

      renderCard()

      expect(screen.getByText('Could not load the account.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Edit details' })).toBeDisabled()
    })

    // The phone comes from the rider's record, so a failed account must not take it off the page.
    it("keeps the rider's phone as a link when the account cannot be loaded", () => {
      withAccount(undefined, true)

      renderCard()

      expect(screen.getByRole('link', { name: '+306912345678' })).toHaveAttribute('href', 'tel:+306912345678')
      expect(screen.getByText('Could not load the account.')).toBeInTheDocument()
    })

    it('still says there is no phone when the account cannot be loaded', () => {
      withAccount(undefined, true)

      renderCard(courier({ phoneNumber: null as unknown as string }))

      expect(screen.getByText(t('couriers.details.noPhone'))).toBeInTheDocument()
    })

    it('shows no phone line at all for an erased rider whose account cannot be loaded', () => {
      withAccount(undefined, true)

      const { container } = renderCard(
        courier({
          deactivatedAt: new Date('2026-11-21T10:00:00.000Z'),
          personalErasedAt: new Date('2026-11-22T10:00:00.000Z'),
        }),
      )

      expect(screen.getByText('Could not load the account.')).toBeInTheDocument()
      expect(container).not.toHaveTextContent('+306912345678')
      expect(container).not.toHaveTextContent(t('couriers.field.phoneNumber'))
      expect(screen.queryByText(t('couriers.details.noPhone'))).toBeNull()
    })
  })

  describe('Deactivate (AC-1, AC-6, cross check 1)', () => {
    const open = () => {
      renderCard()
      fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
      return screen.getByRole('dialog')
    }
    const confirm = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Deactivate' })

    it('the confirm names the rider and every effect of deactivating', () => {
      const dialog = open()

      expect(within(dialog).getByRole('heading', { name: 'Deactivate Nikos Pappas' })).toBeInTheDocument()
      // AC-1's effects, in words an admin reads before confirming.
      expect(dialog).toHaveTextContent(/signed out on every phone/i)
      expect(dialog).toHaveTextContent(/set Offline/)
      expect(dialog).toHaveTextContent(/can no longer sign in or get offers/i)
      expect(dialog).toHaveTextContent(/shift bookings that have not ended are dropped/i)
      // AC-2: what stays.
      expect(dialog).toHaveTextContent(/deliveries, pay and records stay/i)
      // When it is refused.
      expect(dialog).toHaveTextContent(/holds a job or has an open SOS cannot be deactivated/i)
      // The reason is shown to the rider, so the admin is told.
      expect(dialog).toHaveTextContent(/The rider sees it in their account history/i)
    })

    it('needs a reason: the confirm is off while the reason is empty or only spaces, and nothing is sent', () => {
      const dialog = open()

      expect(reasonBox()).toHaveValue('')
      expect(confirm(dialog)).toBeDisabled()

      type(reasonBox(), '     ')
      expect(confirm(dialog)).toBeDisabled()

      fireEvent.submit(reasonBox().closest('form') as HTMLFormElement)
      expect(mockDeactivate).not.toHaveBeenCalled()
    })

    it('the reason is 1 to 300 characters: 1 and 300 pass, 301 does not', () => {
      const dialog = open()

      expect(REASON_MAX).toBe(300)
      expect(reasonBox()).toHaveAttribute('maxLength', '300')

      type(reasonBox(), 'x')
      expect(confirm(dialog)).toBeEnabled()
      type(reasonBox(), 'x'.repeat(300))
      expect(confirm(dialog)).toBeEnabled()
      type(reasonBox(), 'x'.repeat(301))
      expect(confirm(dialog)).toBeDisabled()

      fireEvent.submit(reasonBox().closest('form') as HTMLFormElement)
      expect(mockDeactivate).not.toHaveBeenCalled()
    })

    it('sends the rider and the trimmed reason once, says it is done, and closes', async () => {
      const dialog = open()
      type(reasonBox(), '  Left the co-op in November  ')

      fireEvent.click(confirm(dialog))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockDeactivate).toHaveBeenCalledTimes(1)
      expect(mockDeactivate).toHaveBeenCalledWith({ id: 'rider-1', reason: 'Left the co-op in November' })
      expect(mockReactivate).not.toHaveBeenCalled()
      expect(mockToast).toHaveBeenCalledWith({ title: "Nikos Pappas's account is deactivated." })
    })

    it.each([
      'This rider holds a job. Move it first.',
      'This rider has an open SOS. Close it first.',
      'This login is also an admin. Take the admin role away first.',
      "This rider's account is already deactivated.",
    ])('a refusal is shown in the server\'s own words ("%s"), and the dialog stays open', async (sentence) => {
      mockDeactivate.mockReturnValue(refusesWith({ status: 409, message: sentence }))
      const dialog = open()
      type(reasonBox(), 'Left the co-op')

      fireEvent.click(confirm(dialog))

      expect(await screen.findByRole('alert')).toHaveTextContent(sentence)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(mockToast).not.toHaveBeenCalled()
      // The reason typed is still there to send again.
      expect(reasonBox()).toHaveValue('Left the co-op')
    })

    it('a failure with no sentence from the server still says something in words', async () => {
      mockDeactivate.mockReturnValue(refusesWith({ status: 500 }))
      const dialog = open()
      type(reasonBox(), 'Left the co-op')

      fireEvent.click(confirm(dialog))

      expect(await screen.findByRole('alert')).toHaveTextContent('This could not be saved. Please try again.')
    })

    it('Cancel sends nothing and closes; opening again starts with an empty reason and no old error', async () => {
      mockDeactivate.mockReturnValue(refusesWith({ message: 'This rider holds a job. Move it first.' }))
      const dialog = open()
      type(reasonBox(), 'Left the co-op')
      fireEvent.click(confirm(dialog))
      await screen.findByRole('alert')

      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockDeactivate).toHaveBeenCalledTimes(1)

      fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
      expect(reasonBox()).toHaveValue('')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('while it is being sent, the confirm is off, so it cannot be sent twice', () => {
      mutationLoading = true
      const dialog = open()
      type(reasonBox(), 'Left the co-op')

      // The button shows a spinner beside its word while the request runs.
      expect(within(dialog).getByRole('button', { name: /Deactivate/ })).toBeDisabled()
      fireEvent.submit(reasonBox().closest('form') as HTMLFormElement)
      expect(mockDeactivate).not.toHaveBeenCalled()
    })
  })

  describe('Reactivate (AC-3, AC-6, cross check 9)', () => {
    const open = () => {
      withAccount(account({ deactivatedAt: '2026-11-21T10:00:00.000Z' }))
      renderCard(courier({ deactivatedAt: new Date('2026-11-21T10:00:00.000Z') }))
      fireEvent.click(screen.getByRole('button', { name: 'Reactivate' }))
      return screen.getByRole('dialog')
    }
    const confirm = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Reactivate' })

    it('the confirm names the rider and says what happens: same login and history, Offline, password cleared', () => {
      const dialog = open()

      expect(within(dialog).getByRole('heading', { name: 'Reactivate Nikos Pappas' })).toBeInTheDocument()
      expect(dialog).toHaveTextContent(/keep their login and history/i)
      expect(dialog).toHaveTextContent(/Offline/)
      expect(dialog).toHaveTextContent(/password is cleared/i)
      expect(dialog).toHaveTextContent(/Forgot password/)
    })

    it('the reason is optional: the confirm is on at once, and no reason is sent as none', async () => {
      const dialog = open()

      expect(within(dialog).getByLabelText('Reason (optional)')).toHaveValue('')
      expect(confirm(dialog)).toBeEnabled()
      fireEvent.click(confirm(dialog))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockReactivate).toHaveBeenCalledTimes(1)
      expect(mockReactivate).toHaveBeenCalledWith({ id: 'rider-1', reason: undefined })
      expect(mockDeactivate).not.toHaveBeenCalled()
      expect(mockToast).toHaveBeenCalledWith({ title: "Nikos Pappas's account is active again." })
    })

    it('a reason, when given, is sent trimmed', async () => {
      const dialog = open()
      type(reasonBox(), '  Came back for the winter ')

      fireEvent.click(confirm(dialog))

      await waitFor(() => expect(mockReactivate).toHaveBeenCalledTimes(1))
      expect(mockReactivate).toHaveBeenCalledWith({ id: 'rider-1', reason: 'Came back for the winter' })
    })

    it("a refusal is shown in the server's own words, and the dialog stays open", async () => {
      mockReactivate.mockReturnValue(refusesWith({ status: 409, message: "This rider's account is not deactivated." }))
      const dialog = open()

      fireEvent.click(confirm(dialog))

      expect(await screen.findByRole('alert')).toHaveTextContent("This rider's account is not deactivated.")
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(mockToast).not.toHaveBeenCalled()
    })
  })

  describe('Edit details (AC-4, AC-6, cross check 11)', () => {
    const open = () => {
      renderCard()
      fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
      return screen.getByRole('dialog')
    }
    const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement
    const save = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Save' })

    it('opens filled with the stored names, phone, login email and emergency contact', () => {
      const dialog = open()

      expect(within(dialog).getByRole('heading', { name: 'Edit details' })).toBeInTheDocument()
      expect(box('First name')).toHaveValue('Nikos')
      expect(box('Last name')).toHaveValue('Pappas')
      expect(box('Phone')).toHaveValue('+306912345678')
      expect(box('Login email')).toHaveValue('nikos@coop.gr')
      expect(box('Emergency contact name')).toHaveValue('Maria Pappa')
      expect(box('Emergency contact phone')).toHaveValue('+306922222222')
      // The admin is told the rider will see the change.
      expect(dialog).toHaveTextContent(/Every change is recorded, and the rider sees it/i)
    })

    it('sends only both names plus the fields the admin actually changed (leaving untouched fields out)', async () => {
      const dialog = open()
      type(box('First name'), 'Nikolaos')
      type(box('Phone'), '+306911111111')
      type(box('Emergency contact name'), 'Eleni Pappa')

      fireEvent.click(save(dialog))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockEdit).toHaveBeenCalledTimes(1)
      const sent = mockEdit.mock.calls[0][0]
      expect(sent).toEqual({
        id: 'rider-1',
        input: {
          firstName: 'Nikolaos',
          lastName: 'Pappas',
          phoneNumber: '+306911111111',
          emergencyContactName: 'Eleni Pappa',
        },
      })
      // Untouched email and emergencyContactPhone are omitted so the backend keeps them as stored.
      expect(Object.keys(sent.input).sort()).toEqual(
        ['emergencyContactName', 'firstName', 'lastName', 'phoneNumber'].sort()
      )
      expect(mockToast).toHaveBeenCalledWith({ title: 'Details saved.' })
    })

    it('warns that a new login email signs the rider out and that the old address is told, only once the email differs', () => {
      const dialog = open()

      expect(within(dialog).queryByRole('note')).not.toBeInTheDocument()

      type(box('Login email'), 'nikos.new@coop.gr')
      const note = within(dialog).getByRole('note')
      expect(note).toHaveTextContent(/signs the rider out on every phone/i)
      expect(note).toHaveTextContent(/old address is told/i)

      type(box('Login email'), 'nikos@coop.gr')
      expect(within(dialog).queryByRole('note')).not.toBeInTheDocument()
    })

    it('the same email in other capitals or with spaces around it is not a change: no warning', () => {
      const dialog = open()

      type(box('Login email'), '  NIKOS@Coop.GR ')

      expect(within(dialog).queryByRole('note')).not.toBeInTheDocument()
    })

    it('a changed email is sent with the rest', async () => {
      const dialog = open()
      type(box('Login email'), 'nikos.new@coop.gr')

      fireEvent.click(save(dialog))

      await waitFor(() => expect(mockEdit).toHaveBeenCalledTimes(1))
      expect(mockEdit.mock.calls[0][0].input.email).toBe('nikos.new@coop.gr')
    })

    it.each([
      'That email is already used by another account.',
      'That phone is already used by another rider.',
    ])('a refusal is shown in the server\'s own words ("%s"), the dialog stays open and keeps what was typed', async (sentence) => {
      mockEdit.mockReturnValue(refusesWith({ status: 409, message: sentence }))
      const dialog = open()
      type(box('Login email'), 'taken@coop.gr')

      fireEvent.click(save(dialog))

      expect(await screen.findByRole('alert')).toHaveTextContent(sentence)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(box('Login email')).toHaveValue('taken@coop.gr')
      expect(mockToast).not.toHaveBeenCalled()
    })

    it("the backend's validation list (a 400) is shown in words too", async () => {
      mockEdit.mockReturnValue(refusesWith({ status: 400, message: ['email must be an email'] }))
      const dialog = open()
      // Use a valid-shaped email so client validation lets Save submit and reach the backend 400.
      type(box('Login email'), 'bad@example.com')

      fireEvent.click(save(dialog))

      expect(await screen.findByRole('alert')).toHaveTextContent('email must be an email')
    })

    it('a failure with no sentence from the server still says something in words', async () => {
      mockEdit.mockReturnValue(refusesWith(undefined))
      const dialog = open()

      fireEvent.click(save(dialog))

      expect(await screen.findByRole('alert')).toHaveTextContent('The details could not be saved. Please try again.')
    })

    it.each(['First name', 'Last name', 'Login email'])('Save is off while "%s" is empty, and nothing is sent', (label) => {
      const dialog = open()

      type(box(label), '   ')

      expect(save(dialog)).toBeDisabled()
      fireEvent.submit(box(label).closest('form') as HTMLFormElement)
      expect(mockEdit).not.toHaveBeenCalled()
    })

    it('Cancel sends nothing', async () => {
      const dialog = open()
      type(box('First name'), 'Nikolaos')

      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockEdit).not.toHaveBeenCalled()
    })

    it('a rider with no phone, email or emergency contact opens with empty boxes, not "null"', () => {
      withAccount(account({ email: null, emergencyContactName: null, emergencyContactPhone: null }))
      renderCard(courier({ phoneNumber: null as unknown as string }))
      fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))

      expect(box('Phone')).toHaveValue('')
      expect(box('Login email')).toHaveValue('')
      expect(box('Emergency contact name')).toHaveValue('')
      expect(box('Emergency contact phone')).toHaveValue('')
    })

    // ---- Row 384: the rider's own phone ----
    it.each([
      ['+30 (0)690 000 0000', '+306900000000'],
      ['+30-690-000-0000', '+306900000000'],
      ['+39 06 6982 1234', '+390669821234'],
    ])('a phone changed to %s is sent as %s', async (typed, kept) => {
      const dialog = open()
      type(box('Phone'), typed)
      expect(box('Phone')).not.toHaveAttribute('aria-invalid', 'true')

      fireEvent.click(save(dialog))

      await waitFor(() => expect(mockEdit).toHaveBeenCalledTimes(1))
      expect(mockEdit.mock.calls[0][0].input.phoneNumber).toBe(kept)
    })

    it.each(['+30 (0)690 000 000', '+30 00 690 000 0000', '+0306900000000', '690-000-0000'])(
      'a phone changed to %s is refused with the words, and nothing is sent',
      (typed) => {
        const dialog = open()
        type(box('Phone'), typed)

        expect(within(dialog).getByText(t('couriers.add.phoneProblem'))).toBeInTheDocument()
        expect(save(dialog)).toBeDisabled()
        fireEvent.submit(box('Phone').closest('form') as HTMLFormElement)
        expect(mockEdit).not.toHaveBeenCalled()
      },
    )

    it.each(['+306912345678', '+3006912345678', '+30 (0)691 234 5678', '6900000000'])(
      'a stored phone %s left as it is is not sent, and does not stop an edit of the name',
      async (stored) => {
        renderCard(courier({ phoneNumber: stored }))
        fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
        const dialog = screen.getByRole('dialog')
        type(box('First name'), 'Nikolaos')

        expect(save(dialog)).toBeEnabled()
        fireEvent.click(save(dialog))

        await waitFor(() => expect(mockEdit).toHaveBeenCalledTimes(1))
        expect(mockEdit.mock.calls[0][0].input).not.toHaveProperty('phoneNumber')
      },
    )

    // ---- Row 264: client validation and changed-only submission ----

    it('shows its message and disables Save when a changed phone, email, or emergency phone is invalid', () => {
      const dialog = open()

      // Bad changed phone (no leading +)
      type(box('Phone'), '6900000000')
      expect(within(dialog).getByText(t('couriers.add.phoneProblem'))).toBeInTheDocument()
      expect(box('Phone')).toHaveAttribute('aria-invalid', 'true')
      expect(save(dialog)).toBeDisabled()
      fireEvent.submit(box('Phone').closest('form') as HTMLFormElement)
      expect(mockEdit).not.toHaveBeenCalled()

      // Restore phone -> problem clears and Save comes back
      type(box('Phone'), '+306912345678')
      expect(within(dialog).queryByText(t('couriers.add.phoneProblem'))).not.toBeInTheDocument()
      expect(save(dialog)).toBeEnabled()

      // Bad changed email
      type(box('Login email'), 'not-an-email')
      expect(within(dialog).getByText(t('couriers.add.emailProblem'))).toBeInTheDocument()
      expect(box('Login email')).toHaveAttribute('aria-invalid', 'true')
      expect(save(dialog)).toBeDisabled()
      type(box('Login email'), 'nikos@coop.gr')
      expect(save(dialog)).toBeEnabled()

      // Local (non-international) changed emergency phone
      type(box('Emergency contact phone'), '6900000000')
      expect(within(dialog).getByText(t('couriers.account.emergencyPhoneProblem'))).toBeInTheDocument()
      expect(box('Emergency contact phone')).toHaveAttribute('aria-invalid', 'true')
      expect(save(dialog)).toBeDisabled()
      fireEvent.submit(box('Emergency contact phone').closest('form') as HTMLFormElement)
      expect(mockEdit).not.toHaveBeenCalled()
    })

    it('allows emptying Phone and Emergency contact phone and sends empty strings for them', async () => {
      const dialog = open()

      type(box('Phone'), '')
      type(box('Emergency contact phone'), '')

      expect(within(dialog).queryByText(t('couriers.add.phoneProblem'))).not.toBeInTheDocument()
      expect(within(dialog).queryByText(t('couriers.account.emergencyPhoneProblem'))).not.toBeInTheDocument()
      expect(save(dialog)).toBeEnabled()

      fireEvent.click(save(dialog))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockEdit).toHaveBeenCalledWith({
        id: 'rider-1',
        input: {
          firstName: 'Nikos',
          lastName: 'Pappas',
          phoneNumber: '',
          emergencyContactPhone: '',
        },
      })
    })

    it('sends an emergency phone typed with an extra 0 without it, and refuses any other +30 0… (row 349)', async () => {
      const dialog = open()

      type(box('Emergency contact phone'), '+30 (0)691 234 567')
      expect(within(dialog).getByText(t('couriers.account.emergencyPhoneProblem'))).toBeInTheDocument()
      expect(save(dialog)).toBeDisabled()

      type(box('Emergency contact phone'), '+30 (0)691 234 5678')
      expect(within(dialog).queryByText(t('couriers.account.emergencyPhoneProblem'))).not.toBeInTheDocument()
      fireEvent.click(save(dialog))

      await waitFor(() => expect(mockEdit).toHaveBeenCalledTimes(1))
      expect(mockEdit.mock.calls[0][0].input.emergencyContactPhone).toBe('+306912345678')
    })

    it('compacts a changed phone and a changed emergency phone before sending', async () => {
      const dialog = open()

      type(box('Phone'), '+30 691 111 1111')
      type(box('Emergency contact phone'), '+30 690 000 0000')

      expect(save(dialog)).toBeEnabled()
      fireEvent.click(save(dialog))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(mockEdit).toHaveBeenCalledWith({
        id: 'rider-1',
        input: {
          firstName: 'Nikos',
          lastName: 'Pappas',
          phoneNumber: '+306911111111',
          emergencyContactPhone: '+306900000000',
        },
      })
    })

    it.each([
      ['a local emergency phone saved before the stricter rule', '6900000000'],
      ['a spaced valid emergency phone', '+30 690 000 0000'],
    ])(
      'leaves an untouched saved emergency phone (%s) unchecked and out of the request when only a name changes',
      async (_label, savedEmergencyPhone) => {
        withAccount(account({ emergencyContactPhone: savedEmergencyPhone }))
        renderCard(courier({ phoneNumber: '+30 691 234 5678' }))
        fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
        const dialog = screen.getByRole('dialog')

        type(box('First name'), 'Nikolaos')

        expect(within(dialog).queryByText(t('couriers.account.emergencyPhoneProblem'))).not.toBeInTheDocument()
        expect(within(dialog).queryByText(t('couriers.add.phoneProblem'))).not.toBeInTheDocument()
        expect(save(dialog)).toBeEnabled()

        fireEvent.click(save(dialog))

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(mockEdit).toHaveBeenCalledTimes(1)
        const sent = mockEdit.mock.calls[0][0]
        // Only the two required names go; phone, email and emergency contact are omitted.
        expect(sent).toEqual({
          id: 'rider-1',
          input: {
            firstName: 'Nikolaos',
            lastName: 'Pappas',
          },
        })
        expect(Object.keys(sent.input).sort()).toEqual(['firstName', 'lastName'])
      }
    )
  })

  describe('Account history (AC-5, AC-6)', () => {
    it('says "No changes yet." for a rider with none', () => {
      renderCard()

      expect(screen.getByRole('heading', { name: 'Account history' })).toBeInTheDocument()
      expect(screen.getByText('No changes yet.')).toBeInTheDocument()
    })

    it('says so in words when the history cannot be loaded', () => {
      withChanges(undefined, true)

      renderCard()

      expect(screen.getByText('Could not load the account history.')).toBeInTheDocument()
      expect(screen.queryByText('No changes yet.')).not.toBeInTheDocument()
    })

    it('lists each change in the order given (newest first), with what changed and who did it', () => {
      withChanges([
        change({ id: 'c5', kind: 'REACTIVATED', reason: 'Came back', actorEmail: 'babis.admin@coop.gr' }),
        change({ id: 'c4', kind: 'DEACTIVATED', reason: 'Left the co-op' }),
        change({ id: 'c3', kind: 'PASSWORD_CHANGED', actorIsRider: true, actorEmail: null }),
        change({ id: 'c2', kind: 'FIELD_EDITED', field: 'phoneNumber', oldValue: '+306900000000', newValue: '+306912345678' }),
        change({ id: 'c1', kind: 'PASSWORD_CHANGED', actorEmail: null }),
      ])

      renderCard()

      const lines = screen.getAllByRole('listitem')
      expect(lines).toHaveLength(5)
      says(lines[0], 'Reactivated: Came back', 'by babis.admin@coop.gr')
      says(lines[1], 'Deactivated: Left the co-op', 'by anna.admin@coop.gr')
      says(lines[2], 'Password changed', 'by the rider')
      says(lines[3], 'Phone: +306900000000 → +306912345678', 'by anna.admin@coop.gr')
      // An admin whose login is gone is still "an admin", never blank and never the rider.
      says(lines[4], 'Password changed', 'by an admin')
      // Each line says when.
      for (const line of lines) expect(line).toHaveTextContent(/2026/)
    })

    it('spec 0050: a statement download is in the history, with the month, the format and the admin who did it', () => {
      withChanges([
        change({
          id: 's1',
          kind: 'STATEMENT_DOWNLOADED',
          field: 'statement',
          newValue: '2026-10 PDF',
          actorEmail: 'babis.admin@coop.gr',
        }),
      ])

      renderCard()

      const line = screen.getByRole('listitem')
      says(line, 'Statement downloaded: 2026-10 PDF', 'by babis.admin@coop.gr')
      expect(line).toHaveTextContent(/2026/)
    })

    it("the rider's own action never reads as an admin's, even if an email came with it", () => {
      withChanges([change({ kind: 'PASSWORD_CHANGED', actorIsRider: true, actorEmail: 'someone@coop.gr' })])

      renderCard()

      const line = screen.getByRole('listitem')
      expect(line).toHaveTextContent('by the rider')
      expect(line).not.toHaveTextContent('someone@coop.gr')
    })

    it('shows no count or ranking of changes or deactivations (value 5, cross check 15)', () => {
      withChanges([
        change({ id: 'c3', kind: 'DEACTIVATED', reason: 'Left' }),
        change({ id: 'c2', kind: 'REACTIVATED' }),
        change({ id: 'c1', kind: 'DEACTIVATED', reason: 'Away' }),
      ])

      const { container } = renderCard()

      const text = container.textContent ?? ''
      expect(text).not.toMatch(/\b\d+\s+(changes?|deactivations?|times?)\b/i)
      expect(text).not.toMatch(/deactivated\s+\d+\s*(x|times)/i)
      expect(text).not.toMatch(/total/i)
    })
  })

  describe('accountChangeText: one history line in words', () => {
    it.each([
      [{ kind: 'DEACTIVATED', reason: 'Left the co-op' }, 'Deactivated: Left the co-op'],
      [{ kind: 'DEACTIVATED', reason: null }, 'Deactivated'],
      [{ kind: 'REACTIVATED', reason: 'Came back' }, 'Reactivated: Came back'],
      [{ kind: 'REACTIVATED', reason: null }, 'Reactivated'],
      [{ kind: 'PASSWORD_CHANGED' }, 'Password changed'],
      [{ kind: 'FIELD_EDITED', field: 'firstName', oldValue: 'Nikos', newValue: 'Nikolaos' }, 'First name: Nikos → Nikolaos'],
      [{ kind: 'FIELD_EDITED', field: 'lastName', oldValue: 'Pappas', newValue: 'Pappa' }, 'Last name: Pappas → Pappa'],
      [{ kind: 'FIELD_EDITED', field: 'phoneNumber', oldValue: null, newValue: '+306912345678' }, 'Phone: empty → +306912345678'],
      [
        { kind: 'FIELD_EDITED', field: 'email', oldValue: 'old@coop.gr', newValue: 'new@coop.gr' },
        'Login email: old@coop.gr → new@coop.gr',
      ],
      [
        { kind: 'FIELD_EDITED', field: 'emergencyContactName', oldValue: 'Maria', newValue: null },
        'Emergency contact name: Maria → empty',
      ],
      [
        { kind: 'FIELD_EDITED', field: 'emergencyContactPhone', oldValue: null, newValue: '+306922222222' },
        'Emergency contact phone: empty → +306922222222',
      ],
      [{ kind: 'FIELD_EDITED', field: 'deliverySetting', oldValue: 'MANUAL', newValue: 'AUTO_ACCEPT' }, 'Offers: MANUAL → AUTO_ACCEPT'],
    ] as Array<[Partial<CourierAccountChangeAdminDto>, string]>)('%j reads "%s"', (overrides, expected) => {
      expect(accountChangeText(change(overrides), t)).toBe(expected)
    })

    it('a field this page has no words for is shown as sent, and a kind it does not know as its name', () => {
      expect(accountChangeText(change({ kind: 'FIELD_EDITED', field: 'vehiclePlate', oldValue: 'A', newValue: 'B' }), t)).toBe(
        'vehiclePlate: A → B'
      )
      expect(accountChangeText(change({ kind: 'SOMETHING_NEW' }), t)).toBe('SOMETHING_NEW')
    })

    // Spec 0050 (cross check 14): an admin downloaded the rider's monthly statement.
    it('a statement download reads "Statement downloaded:" with the month and the format', () => {
      expect(
        accountChangeText(change({ kind: 'STATEMENT_DOWNLOADED', field: 'statement', newValue: '2026-10 PDF' }), t)
      ).toBe('Statement downloaded: 2026-10 PDF')
      expect(
        accountChangeText(change({ kind: 'STATEMENT_DOWNLOADED', field: 'statement', newValue: '2026-09 CSV' }), t)
      ).toBe('Statement downloaded: 2026-09 CSV')
    })

    it('a statement download never reads as an edited detail or as a bare kind name', () => {
      const line = accountChangeText(change({ kind: 'STATEMENT_DOWNLOADED', field: 'statement', newValue: '2026-10 PDF' }), t)

      expect(line).not.toContain('→')
      expect(line).not.toContain('empty')
      expect(line).not.toContain('STATEMENT_DOWNLOADED')
    })

    it('a password change never shows a value', () => {
      expect(accountChangeText(change({ kind: 'PASSWORD_CHANGED', oldValue: 'leaked-old', newValue: 'leaked-new' }), t)).toBe(
        'Password changed'
      )
    })
  })

  // Row 269: the backend refuses an admin's change of the emergency phone to a number without + and the country code,
  // with the code EMERGENCY_PHONE_NOT_INTERNATIONAL, and never refuses a phone sent back unchanged. Since row 264 the
  // Edit details dialog checks a changed emergency phone itself (and sends nothing), and sends only the fields the
  // admin changed, so an untouched emergency phone is never in the request. A refusal from the server still reaches
  // the dialog, in the admin's language.
  describe('Row 269: the emergency phone refusal, and an unchanged phone never refused', () => {
    // The server's sentence, from adminweb's word for word copies of the backend (checked by translations.test.ts).
    const ENGLISH = en.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL
    const GREEK = el.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL
    // The error the hand edited SDK builds from the backend's 400 (its message is the English sentence).
    const refusal = () => new ApiError('EMERGENCY_PHONE_NOT_INTERNATIONAL' as never, ENGLISH, 400)

    // Opens Edit details in the given language, for a rider whose account is stored as `stored`.
    const openIn = (language: 'en' | 'el', stored: Record<string, unknown> = {}) => {
      withAccount(account(stored))
      const i18n = createI18n(language)
      render(
        <I18nextProvider i18n={i18n}>
          <CourierAccountCard courier={courier()} name="Nikos Pappas" />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: i18n.t('couriers.account.editDetails') }))
      const dialog = screen.getByRole('dialog')
      return {
        i18n,
        dialog,
        firstName: within(dialog).getByLabelText(i18n.t('couriers.field.firstName')) as HTMLInputElement,
        phone: within(dialog).getByLabelText(i18n.t('couriers.field.emergencyContactPhone')) as HTMLInputElement,
        save: within(dialog).getByRole('button', { name: i18n.t('common.save') }),
      }
    }

    describe.each([
      ['English', 'en' as const],
      ['Greek', 'el' as const],
    ])('in %s', (_name, language) => {
      it.each(['123', '6912345678'])(
        'a changed phone "%s" that is not international is refused in the dialog: the problem in words, nothing sent, the dialog open with the number still typed',
        async (typed) => {
          const { i18n, dialog, phone, save } = openIn(language)
          type(phone, typed)

          const problem = i18n.t('couriers.account.emergencyPhoneProblem')
          expect(within(dialog).getByText(problem)).toBeInTheDocument()
          expect(phone).toHaveAttribute('aria-invalid', 'true')
          expect(save).toBeDisabled()

          // Neither the button nor a submit of the form (Enter) sends it.
          fireEvent.click(save)
          fireEvent.submit(phone.closest('form') as HTMLFormElement)
          // Give any request a chance to start before saying none did.
          await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
          expect(mockEdit).not.toHaveBeenCalled()
          expect(mockToast).not.toHaveBeenCalled()
          expect(phone).toHaveValue(typed)
          expect(within(dialog).getByText(problem)).toBeInTheDocument()
        }
      )

      it("if the server refuses a number anyway, the server's sentence is shown in the admin's language, the dialog stays open, no toast", async () => {
        mockEdit.mockReturnValue({ unwrap: () => Promise.reject(refusal()) })
        const { i18n, dialog, phone, save } = openIn(language)
        type(phone, '+306912345678')
        // The card itself accepts this number.
        expect(within(dialog).queryByText(i18n.t('couriers.account.emergencyPhoneProblem'))).not.toBeInTheDocument()
        expect(save).toBeEnabled()

        fireEvent.click(save)

        const alert = await screen.findByRole('alert')
        expect(mockEdit).toHaveBeenCalledTimes(1)
        expect(mockEdit.mock.calls[0][0].input.emergencyContactPhone).toBe('+306912345678')
        if (language === 'el') {
          expect(alert).toHaveTextContent(GREEK)
          expect(alert).not.toHaveTextContent(ENGLISH)
        } else {
          expect(alert).toHaveTextContent(ENGLISH)
        }
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(phone).toHaveValue('+306912345678')
        expect(mockToast).not.toHaveBeenCalled()
      })
    })

    it.each([
      ['an old number that is not international', '123'],
      ['an old number with spaces and brackets', '(691) 234 5678'],
      ['a good international number', '+306922222222'],
      ['no number at all', ''],
      ['no number at all (null)', null],
    ])(
      'a save that changes only the name, for a rider with %s stored, is sent with the new name and no emergency phone at all',
      async (_what, stored) => {
        const { i18n, dialog, firstName, save } = openIn('en', { emergencyContactPhone: stored })
        type(firstName, 'Nikolaos')

        expect(within(dialog).queryByText(i18n.t('couriers.account.emergencyPhoneProblem'))).not.toBeInTheDocument()
        expect(save).toBeEnabled()
        fireEvent.click(save)

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(mockEdit).toHaveBeenCalledTimes(1)
        const sent = mockEdit.mock.calls[0][0]
        expect(sent.input.firstName).toBe('Nikolaos')
        // No key at all, so the server keeps the stored phone and can never refuse this save for it.
        expect(Object.prototype.hasOwnProperty.call(sent.input, 'emergencyContactPhone')).toBe(false)
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(mockToast).toHaveBeenCalledWith({ title: 'Details saved.' })
      }
    )

    it('a changed good phone typed with spaces is sent compacted', async () => {
      const { phone, save } = openIn('en')
      type(phone, '+30 691 234 5678')

      fireEvent.click(save)

      await waitFor(() => expect(mockEdit).toHaveBeenCalledTimes(1))
      expect(mockEdit.mock.calls[0][0]).toEqual({
        id: 'rider-1',
        input: { firstName: 'Nikos', lastName: 'Pappas', emergencyContactPhone: '+306912345678' },
      })
    })
  })
})
