// Row 394: a split request a colleague answered first. The store, the API endpoints and the SDK are the real ones; only
// `fetch` is faked. After the refusal the server's list no longer holds the request, so its row leaves.
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fakeServer, ok, refused } from '../../test-utils/fakeServer'
import { makeStore } from '../../redux/store'
import { createI18n } from '../../i18n/createI18n'
import { setAccessToken } from '../auth/slices/authSlice'
import { SplitRequestsPage } from './SplitRequestsPage'
import { SPLIT_COUNT_POLL_MS } from './SplitRequestsBadge'

jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))

const server = fakeServer()
const LIST = 'GET /api/admin/v1/split-requests'
const DELIVERY = 'delivery-abcdef123456'
const NOT_OPEN = {
  en: 'This split request was already answered or closed.',
  el: 'Αυτό το αίτημα διαχωρισμού έχει ήδη απαντηθεί ή κλείσει.',
}

const request = {
  id: 'split-1',
  deliveryId: DELIVERY,
  courierId: 'rider-1',
  courierName: 'Nikos Rider',
  restaurantName: 'Volos Test Kitchen',
  orderReference: 'ORDER-77',
  currentBoxSize: 'LARGE',
  legNumber: null,
  legCount: null,
  proposedLegs: [{ boxSize: 'LARGE' }, { boxSize: 'SMALL' }],
  createdAt: '2026-11-21T12:00:00.000Z',
  waitedMinutes: 6,
}

const line = (messageCode: string, params: Record<string, unknown> = {}, adminLabel: string | null = 'Maria') => ({
  id: `event-${messageCode}-${params.splitId ?? 'split-1'}`,
  type: messageCode,
  actor: 'ADMIN',
  eventSource: 'OPENCOURIER',
  transitionSuccessful: true,
  message: null,
  messageCode,
  messageParams: { splitId: 'split-1', ...params },
  createdAt: '2026-11-21T12:05:00.000Z',
  adminLabel,
})

type Setup = { record?: unknown[] | 'fails'; code?: string; language?: 'en' | 'el'; refusalStatus?: number; keepRow?: boolean }

async function open({ record = [], code = 'SPLIT_NOT_OPEN', language = 'en', refusalStatus = 409, keepRow }: Setup = {}) {
  let answered = false
  server.answer = (sent) => {
    if (sent.method === 'POST') {
      answered = true
      return refused(refusalStatus, code, 'raw server English')
    }
    if (sent.path === '/api/admin/v1/split-requests') return ok(answered && !keepRow ? [] : [request])
    if (sent.path.endsWith('/events')) return record === 'fails' ? refused(500) : ok(record)
    return ok({})
  }
  const store = makeStore()
  store.dispatch(setAccessToken('token'))
  render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <SplitRequestsPage />
      </I18nextProvider>
    </Provider>,
  )
  await screen.findByTestId('split-request-split-1')
}

const row = () => within(screen.getByTestId('split-request-split-1'))
const press = (name: string) => fireEvent.click(row().getByRole('button', { name }))
// The row has left and the order's record has been asked for and answered.
async function settled() {
  await waitFor(() => expect(screen.queryByTestId('split-request-split-1')).toBeNull())
  await waitFor(() => expect(server.lines()).toContain(`GET /api/admin/v1/deliveries/${DELIVERY}/events`))
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
}
const notice = () => screen.getByRole('alert')

describe('the answer a colleague gave first stays readable', () => {
  const stillSays = () => {
    expect(notice()).toHaveTextContent(NOT_OPEN.en)
    expect(notice()).toHaveTextContent('Volos Test Kitchen')
    expect(within(notice()).getByRole('link', { name: '123456' })).toHaveAttribute('href', `/deliveries/${DELIVERY}`)
  }

  it('after Confirm: the row leaves, the refusal, the restaurant and the order stay, until Close', async () => {
    await open()
    press('Confirm')
    await settled()
    stillSays()
    expect(screen.getByText('No rider is waiting for a split.')).toBeInTheDocument()

    fireEvent.click(within(notice()).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(NOT_OPEN.en)).toBeNull()
  })

  it('the same after It fits, then Refuse the split', async () => {
    await open()
    press('It fits')
    press('Refuse the split')
    await settled()
    stillSays()
  })

  it('is still there after the next poll of the empty list', async () => {
    jest.useFakeTimers()
    try {
      await open()
      press('Confirm')
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100)
      })
      const before = server.count(LIST)
      await act(async () => {
        await jest.advanceTimersByTimeAsync(SPLIT_COUNT_POLL_MS + 100)
      })
      expect(server.count(LIST)).toBeGreaterThan(before)
      stillSays()
    } finally {
      jest.useRealTimers()
    }
  })
})

describe('how it ended', () => {
  const ENDINGS = [
    ['SPLIT_CONFIRMED', { count: 3 }, 'Answer by Maria: split into 3 boxes.', 'Απάντηση από Maria: διαχωρισμός σε 3 κουτιά.'],
    ['SPLIT_REFUSED', {}, 'Answer by Maria: it fits.', 'Απάντηση από Maria: χωράει.'],
    [
      'SPLIT_LEFT',
      {},
      'The rider left without an answer. The order was cancelled; the restaurant sends it again.',
      'Ο διανομέας έφυγε χωρίς απάντηση. Η παραγγελία ακυρώθηκε· το κατάστημα τη στέλνει ξανά.',
    ],
    ['SPLIT_VOIDED', {}, 'The order moved on before anyone answered.', 'Η παραγγελία προχώρησε πριν απαντήσει κάποιος.'],
  ] as const

  it.each(ENDINGS.flatMap(([code, params, en, el]) => [[code, params, 'en', en], [code, params, 'el', el]] as const))(
    '%s in %s',
    async (code, params, language, sentence) => {
      await open({ language, record: [line(code, params)] })
      press(language === 'en' ? 'Confirm' : createI18n('el').t('common.confirm'))
      await settled()
      expect(notice()).toHaveTextContent(NOT_OPEN[language])
      expect(await within(notice()).findByText(sentence)).toBeInTheDocument()
    },
  )

  it("counts only this request's own line, not an earlier split of the same order", async () => {
    await open({
      record: [line('SPLIT_CONFIRMED', { splitId: 'split-0', count: 4 }, 'Petros'), line('SPLIT_REFUSED')],
    })
    press('Confirm')
    await settled()
    expect(await within(notice()).findByText('Answer by Maria: it fits.')).toBeInTheDocument()
    expect(notice()).not.toHaveTextContent('Petros')
  })

  it.each([
    ['en', 'Answer by someone else: it fits.', 'Confirm'],
    ['el', 'Απάντηση από κάποιον άλλον: χωράει.', createI18n('el').t('common.confirm')],
  ] as const)('with no admin name (%s): "someone else"', async (language, sentence, button) => {
    await open({ language, record: [line('SPLIT_REFUSED', {}, null)] })
    press(button)
    await settled()
    expect(await within(notice()).findByText(sentence)).toBeInTheDocument()
  })

  it.each([
    ['the record cannot be read', 'fails' as const],
    ['the record has no line for it', [line('SPLIT_CONFIRMED', { splitId: 'split-0', count: 2 })]],
  ])('when %s: the refusal alone', async (_what, record) => {
    await open({ record })
    press('Confirm')
    await settled()
    expect(notice()).toHaveTextContent(NOT_OPEN.en)
    expect(notice().querySelectorAll('p')).toHaveLength(2)
  })
})

describe('every other refusal stays in its own row', () => {
  it.each([
    ['a 409 with another code', 409, 'SOME_OTHER_CODE'],
    ['the order changed', 409, 'SPLIT_DELIVERY_CHANGED'],
    ['a server error', 500, 'ERROR'],
  ])('%s', async (_what, refusalStatus, code) => {
    await open({ refusalStatus, code, keepRow: true })
    press('Confirm')
    expect(await row().findByRole('alert')).toBeInTheDocument()
    // One alert only: nothing was moved above the list.
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    expect(server.lines().some((each) => each.endsWith('/events'))).toBe(false)
  })
})
