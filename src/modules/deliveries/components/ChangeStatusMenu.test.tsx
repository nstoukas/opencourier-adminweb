import React, { useState } from 'react'
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { useSubmitDeliveryEventMutation } from '@/api/deliveriesApi'
import { Toaster, useToast } from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { EnumDeliveryEventType } from '@/shared-types'
import { ChangeStatusMenu } from './ChangeStatusMenu'

// Spec 0100 (AC-10): the question before a status step, on the real menu and the real dialog.

jest.mock('../../../api/deliveriesApi', () => ({ useSubmitDeliveryEventMutation: jest.fn() }))

const send = jest.fn()

// Like the real hook: isLoading is true from the call until the server answers, so the button can be disabled.
function useFakeSubmit() {
  const [isLoading, setLoading] = useState(false)
  const submit = (body: unknown) => {
    setLoading(true)
    const answer = Promise.resolve(send(body)).finally(() => setLoading(false))
    return { unwrap: () => answer }
  }
  return [submit, { isLoading }]
}

const delivery = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 'd1',
    status: 'ASSIGNING_COURIER',
    courierId: null,
    matchedCourierId: 'c-eleni',
    ...overrides,
  }) as unknown as DeliveryAdminDto

const EVENTS = [EnumDeliveryEventType.ACCEPTED]

function view(current: DeliveryAdminDto, events = EVENTS) {
  return (
    <>
      <Toaster />
      <ChangeStatusMenu
        delivery={current}
        events={events}
        riderName={(id) => (id === 'c-eleni' ? 'Eleni K' : id === 'c-nikos' ? 'Nikos P' : id)}
      />
    </>
  )
}

const trigger = () => screen.getByRole('button', { name: 'Change status' })

// Opens the menu with the keyboard and picks a step, which asks the question.
function ask(eventName: string) {
  fireEvent.keyDown(trigger(), { key: 'Enter' })
  fireEvent.click(screen.getByRole('menuitem', { name: eventName }))
  return screen.getByRole('alertdialog')
}

const yes = () => within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Change status' })
const no = () => within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' })
const CHANGED = 'It changed meanwhile, so nothing was sent. Check it and try again.'

beforeEach(() => {
  jest.clearAllMocks()
  // Like the real server: a step that worked answers with the delivery, now in its new status.
  send.mockResolvedValue({ id: 'd1', status: 'ACCEPTED' })
  ;(useSubmitDeliveryEventMutation as jest.Mock).mockImplementation(useFakeSubmit)
})

// The toasts live outside React, so one test's message would still be on screen in the next.
afterEach(() => {
  const { result } = renderHook(() => useToast())
  act(() => result.current.dismiss())
})

it('is not there when there is no step to offer', () => {
  render(view(delivery(), []))
  expect(screen.queryByRole('button', { name: 'Change status' })).toBeNull()
})

it('asks in a dialog of the app that names the event and the rider, and sends nothing before yes', async () => {
  const browserBox = jest.spyOn(window, 'confirm')
  render(view(delivery()))

  const dialog = ask('Accepted')

  expect(dialog).toHaveTextContent('Sure you want to trigger "Accepted" event?')
  expect(dialog).toHaveTextContent('Rider: Eleni K.')
  expect(send).not.toHaveBeenCalled()
  expect(browserBox).not.toHaveBeenCalled()

  fireEvent.click(yes())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(send).toHaveBeenCalledTimes(1)
  expect(send).toHaveBeenCalledWith({ deliveryId: 'd1', eventType: 'ACCEPTED', courierId: 'c-eleni' })
  browserBox.mockRestore()
})

it('names no rider for a step that is not an accept', () => {
  render(view(delivery({ status: 'ACCEPTED', courierId: 'c-eleni' }), [EnumDeliveryEventType.PICKED_UP]))
  expect(ask('Picked up')).not.toHaveTextContent('Rider:')
})

it('sends nothing on No', async () => {
  render(view(delivery()))
  ask('Accepted')
  fireEvent.click(no())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(send).not.toHaveBeenCalled()
})

it.each([
  ['the status changed', { status: 'ACCEPTED', courierId: 'c-eleni' }],
  ['the offer moved to another rider', { matchedCourierId: 'c-nikos' }],
  ['the offer ended', { matchedCourierId: null }],
])('sends nothing and says so when %s while the question was open', async (_what, change) => {
  const { rerender } = render(view(delivery()))
  ask('Accepted')

  // The 30 second refresh brings the newer delivery; the question still names what it was asked about.
  rerender(view(delivery(change)))
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Rider: Eleni K.')
  fireEvent.click(yes())

  expect(await screen.findByText(CHANGED)).toBeInTheDocument()
  expect(send).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
})

it('still sends when a refresh changed nothing that was asked about', async () => {
  const { rerender } = render(view(delivery()))
  ask('Accepted')
  rerender(view(delivery({ updatedAt: new Date() })))
  fireEvent.click(yes())
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1))
})

it('sends once on a double click, and stays open until the server answers', async () => {
  let answer: (value: unknown) => void = () => {}
  send.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  render(view(delivery()))
  ask('Accepted')

  fireEvent.click(yes())
  fireEvent.click(yes())

  expect(send).toHaveBeenCalledTimes(1)
  expect(yes()).toBeDisabled()
  answer({ id: 'd1', status: 'ACCEPTED' })
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
})

it('puts the focus back on Change status when the dialog closes', async () => {
  render(view(delivery()))
  ask('Accepted')
  // Wait until the focus is inside the dialog, or the closing menu could put it on the button for us.
  await waitFor(() => expect(no()).toHaveFocus())
  fireEvent.click(no())
  await waitFor(() => expect(trigger()).toHaveFocus())
})

it('puts the focus on the box around it when the menu is gone meanwhile', async () => {
  const { rerender, container } = render(view(delivery()))
  ask('Accepted')

  // The delivery moved to a status with no step left, so the button is not there to go back to.
  await waitFor(() => expect(no()).toHaveFocus())
  rerender(view(delivery({ status: 'DROPPED_OFF' }), []))
  fireEvent.click(no())

  // The box is the component's only own element (the dialog is drawn outside it).
  const box = container.querySelector('div.focus\\:outline-none') as HTMLElement
  await waitFor(() => expect(box).toHaveFocus())
})

// jsdom applies no CSS, so the test above cannot see this: a browser refuses to focus a hidden element. The box has
// `empty:hidden`, and with the menu gone it is empty, so in a browser the focus would land nowhere.
it('the box that takes the focus is one a browser can focus', () => {
  const { container } = render(<ChangeStatusMenu delivery={delivery()} events={[]} riderName={(id) => id} />)
  const box = container.querySelector('[tabindex="-1"]') as HTMLElement

  const hiddenByCss = box.childNodes.length === 0 && box.classList.contains('empty:hidden')
  expect(hiddenByCss).toBe(false)
})

// The usual order in a browser: the dialog closes on the server's answer, and the refetch with the new status
// comes later and takes the button, with the focus on it, off the page.
async function sendAndGetFocusBack() {
  ask('Accepted')
  await waitFor(() => expect(no()).toHaveFocus())
  fireEvent.click(yes())
  await waitFor(() => expect(trigger()).toHaveFocus())
}

const theBox = (container: HTMLElement) => container.querySelector('div.focus\\:outline-none') as HTMLElement

it('moves the focus to the box when the refetch takes Change status away after the dialog closed', async () => {
  const { rerender, container } = render(view(delivery()))
  await sendAndGetFocusBack()

  rerender(view(delivery({ status: 'DROPPED_OFF' }), []))

  expect(screen.queryByRole('button', { name: 'Change status' })).toBeNull()
  await waitFor(() => expect(theBox(container)).toHaveFocus())
})

it('does not take the focus from where the admin went meanwhile', async () => {
  const page = (current: DeliveryAdminDto, events = EVENTS) => (
    <>
      <button type="button">Elsewhere</button>
      {view(current, events)}
    </>
  )
  const { rerender } = render(page(delivery()))
  await sendAndGetFocusBack()
  const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
  elsewhere.focus()

  rerender(page(delivery({ status: 'DROPPED_OFF' }), []))

  expect(elsewhere).toHaveFocus()
})

it('leaves the focus alone when the menu goes and no question was ever asked', () => {
  const { rerender } = render(view(delivery()))

  rerender(view(delivery({ status: 'DROPPED_OFF' }), []))

  expect(document.body).toHaveFocus()
})

it("shows the server's refusal", async () => {
  send.mockRejectedValue({ statusCode: 400, code: 'ADMIN_STEP_NEEDS_RIDER', message: 'raw' })
  render(view(delivery()))
  ask('Accepted')
  fireEvent.click(yes())

  expect(await screen.findByText('Delivery status transition failed')).toBeInTheDocument()
  expect(screen.getByText('This step needs a rider on the delivery. Give it to a rider first.')).toBeInTheDocument()
})

// Row 347: the server can answer 200 and leave the step out, so its answer is read.
describe('when the server answers 200', () => {
  // Every title the menu can show, so "nothing extra" is not only one sentence missing.
  const TITLES = /The status did not change|Not accepted yet|It changed meanwhile|Delivery status transition failed/

  it('says the status did not change, and what it still is, when the delivery stands where it stood', async () => {
    send.mockResolvedValue({ id: 'd1', status: 'ASSIGNING_COURIER' })
    render(view(delivery()))
    ask('Accepted')
    fireEvent.click(yes())

    expect(await screen.findByText('The status did not change')).toBeInTheDocument()
    expect(screen.getByText('It is still: Assigning Courier.')).toBeInTheDocument()
    expect(screen.queryByText('It changed meanwhile')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it('says it changed meanwhile, and what it is now, when the delivery stands somewhere else', async () => {
    send.mockResolvedValue({ id: 'd1', status: 'CANCELED' })
    render(view(delivery()))
    ask('Accepted')
    fireEvent.click(yes())

    expect(await screen.findByText('It changed meanwhile')).toBeInTheDocument()
    expect(screen.getByText('The status is now: Canceled.')).toBeInTheDocument()
    expect(screen.queryByText('The status did not change')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it.each([
    ['ASSIGNING_COURIER', EnumDeliveryEventType.ACCEPTED, 'Accepted', 'ACCEPTED'],
    // An accept on a new delivery only offers it to the rider: the step leads to "Assigning Courier".
    ['CREATED', EnumDeliveryEventType.ACCEPTED, 'Accepted', 'ASSIGNING_COURIER'],
    ['ACCEPTED', EnumDeliveryEventType.DISPATCHED, 'Dispatched', 'DISPATCHED'],
    ['DISPATCHED', EnumDeliveryEventType.PICKED_UP, 'Picked up', 'PICKED_UP'],
  ])('says nothing extra when the step worked: %s, %s', async (from, event, label, to) => {
    send.mockResolvedValue({ id: 'd1', status: to })
    render(view(delivery({ status: from, courierId: 'c-eleni' }), [event]))
    ask(label)
    fireEvent.click(yes())

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(send).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(TITLES)).toBeNull()
  })

  it.each([
    ['ASSIGNING_COURIER', 'Η κατάσταση δεν άλλαξε', 'Παραμένει: Αναζήτηση διανομέα.'],
    ['CANCELED', 'Άλλαξε στο μεταξύ', 'Η κατάσταση τώρα: Ακυρώθηκε.'],
  ])('says it in Greek when the answer is %s', async (status, title, description) => {
    send.mockResolvedValue({ id: 'd1', status })
    render(<I18nextProvider i18n={createI18n('el')}>{view(delivery())}</I18nextProvider>)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Αλλαγή κατάστασης' }), { key: 'Enter' })
    fireEvent.click(screen.getByRole('menuitem'))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Αλλαγή κατάστασης' }))

    expect(await screen.findByText(title)).toBeInTheDocument()
    expect(screen.getByText(description)).toBeInTheDocument()
  })

  // Row 347's review: an accept whose offer had just ended becomes a new offer to that same rider.
  it('says not accepted yet, and who the offer is open to, when it is still offered to that rider', async () => {
    send.mockResolvedValue({ id: 'd1', status: 'ASSIGNING_COURIER', matchedCourierId: 'c-eleni' })
    render(view(delivery()))
    ask('Accepted')
    fireEvent.click(yes())

    expect(await screen.findByText('Not accepted yet')).toBeInTheDocument()
    expect(screen.getByText('The offer is open to Eleni K.')).toBeInTheDocument()
    expect(screen.queryByText('The status did not change')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it.each([
    ['somebody else', 'c-nikos'],
    ['nobody', null],
  ])('says the status did not change when it is now offered to %s', async (_who, matchedCourierId) => {
    send.mockResolvedValue({ id: 'd1', status: 'ASSIGNING_COURIER', matchedCourierId })
    render(view(delivery()))
    ask('Accepted')
    fireEvent.click(yes())

    expect(await screen.findByText('The status did not change')).toBeInTheDocument()
    expect(screen.getByText('It is still: Assigning Courier.')).toBeInTheDocument()
    expect(screen.queryByText('Not accepted yet')).toBeNull()
    expect(screen.queryByText(/The offer is open to/)).toBeNull()
  })

  // The answer to a cancel can still name the rider it was offered to: that offer is over.
  it('says it changed meanwhile, never not accepted yet, when it was cancelled while offered to that rider', async () => {
    send.mockResolvedValue({ id: 'd1', status: 'CANCELED', matchedCourierId: 'c-eleni' })
    render(view(delivery()))
    ask('Accepted')
    fireEvent.click(yes())

    expect(await screen.findByText('It changed meanwhile')).toBeInTheDocument()
    expect(screen.queryByText('Not accepted yet')).toBeNull()
  })

  it('says not accepted yet in Greek', async () => {
    send.mockResolvedValue({ id: 'd1', status: 'ASSIGNING_COURIER', matchedCourierId: 'c-eleni' })
    render(<I18nextProvider i18n={createI18n('el')}>{view(delivery())}</I18nextProvider>)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Αλλαγή κατάστασης' }), { key: 'Enter' })
    fireEvent.click(screen.getByRole('menuitem'))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Αλλαγή κατάστασης' }))

    expect(await screen.findByText('Δεν έγινε ακόμη αποδεκτή')).toBeInTheDocument()
    expect(screen.getByText('Η πρόταση είναι ανοιχτή για: Eleni K.')).toBeInTheDocument()
    expect(screen.queryByText('Η κατάσταση δεν άλλαξε')).toBeNull()
  })
})

// Row 387: "the order moved on" reads in the admin's language, and names no delivery id.
it.each([
  ['el', 'Η παραγγελία έχει αλλάξει, οπότε η ενέργεια δεν έγινε. Ελέγξτε την ξανά.'],
  ['en', 'This order has changed, so this was not done. Check it again.'],
] as const)('words CANT_UPDATE_DELIVERY_STATUS in %s, with no id', async (language, sentence) => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined)
  send.mockRejectedValue({
    statusCode: 409,
    code: 'CANT_UPDATE_DELIVERY_STATUS',
    message: 'Delivery d1f0c9e2-raw-id cannot move to ACCEPTED',
  })
  const i18n = createI18n(language)
  render(<I18nextProvider i18n={i18n}>{view(delivery())}</I18nextProvider>)

  fireEvent.keyDown(screen.getByRole('button', { name: i18n.t('deliveries.details.changeStatus') }), { key: 'Enter' })
  fireEvent.click(screen.getByRole('menuitem'))
  const buttons = within(screen.getByRole('alertdialog')).getAllByRole('button')
  fireEvent.click(buttons[buttons.length - 1] as HTMLElement)

  expect(await screen.findByText(sentence)).toBeInTheDocument()
  expect(document.body).not.toHaveTextContent('raw-id')
})
