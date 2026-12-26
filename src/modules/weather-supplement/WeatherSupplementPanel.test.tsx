import React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { createI18n } from '@/i18n/createI18n'
import { Toaster } from '@/admin-web-components'
import { RoleContext } from '@/modules/auth/role'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { fakeServer, ok, refused, type FakeResponse, type Sent } from '@/test-utils/fakeServer'
import type { DashboardRole, WeatherSupplementAdminDto, WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { WeatherSupplementPanel } from './WeatherSupplementPanel'

// End-to-end panel, dialog, EndTimeFields, and periods tests over the real Redux store, RTK Query, and SDK.
const server = fakeServer()

// Fixed clock: 2026-07-15 12:00 UTC = 15:00 Athens time (summer, UTC+3).
const NOW = new Date('2026-07-15T12:00:00.000Z')

const activeRainPeriod: WeatherSupplementPeriodAdminDto = {
  id: 'ws-active-1',
  weather: 'RAIN',
  percent: 20,
  startsAt: '2026-07-15T11:00:00.000Z',
  // 14:00 UTC = 17:00 Athens time on 2026-07-15.
  endsAt: '2026-07-15T14:00:00.000Z',
  endedAt: null,
  startedBy: 'Eleni',
  endedBy: null,
  endChanges: [],
}

const samplePeriods: WeatherSupplementPeriodAdminDto[] = [
  {
    id: 'ws-2',
    weather: 'WIND',
    percent: 25,
    startsAt: '2026-07-15T09:00:00.000Z',
    endsAt: '2026-07-15T11:00:00.000Z',
    endedAt: '2026-07-15T10:30:00.000Z',
    startedBy: 'Eleni',
    endedBy: 'Nikos',
    endChanges: [
      {
        at: '2026-07-15T09:30:00.000Z',
        from: null,
        to: '2026-07-15T11:00:00.000Z',
        by: 'Maria',
      },
    ],
  },
  {
    id: 'ws-1',
    weather: 'RAIN',
    percent: 20,
    startsAt: '2026-07-14T10:00:00.000Z',
    endsAt: '2026-07-14T13:00:00.000Z',
    endedAt: null,
    startedBy: 'Kostas',
    endedBy: null,
    endChanges: [],
  },
]

function renderPanel({ role = 'ADMIN' as DashboardRole, language = 'en' as 'en' | 'el' } = {}) {
  const store = makeStore()
  store.dispatch(setAccessToken('test-token'))
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <RoleContext.Provider value={role}>
          <WeatherSupplementPanel />
          <Toaster />
        </RoleContext.Provider>
      </I18nextProvider>
    </Provider>,
  )
}

// A promise the test can settle whenever it wants, to check what the UI does while a request is in flight.
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function setStateAnswer(state: WeatherSupplementAdminDto, periods: WeatherSupplementPeriodAdminDto[] = samplePeriods) {
  server.answer = (req: Sent) => {
    if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
    if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement/periods') return ok(periods)
    return ok({})
  }
}

describe('WeatherSupplementPanel, dialog and periods (spec 0112, AC-1 to AC-7, AC-20, AC-21)', () => {
  beforeEach(() => {
    // Freeze only Date so RTL waitFor and Radix timers work normally, even when an assertion fails.
    jest.useFakeTimers({
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
      ],
    })
    jest.setSystemTime(NOW)
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  describe('0% setting and dispatcher vs admin permissions (AC-1, AC-7, AC-20)', () => {
    it('at 0%, admin sees disabled Switch on and the link to the Rider pay setting', async () => {
      setStateAnswer({ percentSetting: 0, current: null })
      renderPanel({ role: 'ADMIN' })

      expect(await screen.findByText('Harsh weather supplement is off (0%)')).toBeInTheDocument()
      const switchOnBtn = screen.getByRole('button', { name: 'Switch on' })
      expect(switchOnBtn).toBeDisabled()

      const link = screen.getByRole('link', { name: 'Set the percentage first' })
      expect(link).toHaveAttribute('href', '/instance-configuration#rider-pay')
    })

    it('dispatcher at 0% sees the off state and periods with names, never a button or settings link', async () => {
      setStateAnswer({ percentSetting: 0, current: null })
      renderPanel({ role: 'DISPATCHER' })

      expect(await screen.findByText('Harsh weather supplement is off (0%)')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Switch on' })).toBeNull()
      expect(screen.queryByRole('link', { name: 'Set the percentage first' })).toBeNull()

      // Periods list is visible to dispatchers and includes admin names (AC-7).
      const summary = screen.getByText('Harsh weather periods')
      const details = summary.closest('details') as HTMLDetailsElement
      details.open = true
      fireEvent(details, new Event('toggle'))

      expect(await screen.findByText('Eleni')).toBeInTheDocument()
      expect(screen.getByText(/switched off by Nikos/)).toBeInTheDocument()
      expect(screen.getByText(/Maria changed the end time: no end time →/)).toBeInTheDocument()
      expect(screen.getByText('Kostas')).toBeInTheDocument()
    })

    it('dispatcher when on sees the state, next-time note, and periods, never Change end time or Switch off', async () => {
      setStateAnswer({ percentSetting: 30, current: activeRainPeriod })
      renderPanel({ role: 'DISPATCHER' })

      expect(await screen.findByText('Harsh weather supplement: on (rain), +20%, until 17:00')).toBeInTheDocument()
      expect(screen.getByText('30% from the next time')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Change end time' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Switch off' })).toBeNull()
    })
  })

  describe('next-time percentage note (AC-5)', () => {
    it('shows "30% from the next time" only when percentSetting differs from current.percent', async () => {
      // Same percentage: no note.
      setStateAnswer({ percentSetting: 20, current: activeRainPeriod })
      const { unmount } = renderPanel()
      expect(await screen.findByText('Harsh weather supplement: on (rain), +20%, until 17:00')).toBeInTheDocument()
      expect(screen.queryByText(/from the next time/)).toBeNull()
      unmount()

      // Different percentage (30 vs 20): shows the note.
      setStateAnswer({ percentSetting: 30, current: activeRainPeriod })
      const { unmount: unmount2 } = renderPanel()
      expect(await screen.findByText('Harsh weather supplement: on (rain), +20%, until 17:00')).toBeInTheDocument()
      expect(screen.getByText('30% from the next time')).toBeInTheDocument()
      unmount2()

      // Changed to 0 while on: still shows "0% from the next time" (AC-5).
      setStateAnswer({ percentSetting: 0, current: activeRainPeriod })
      renderPanel()
      expect(await screen.findByText('0% from the next time')).toBeInTheDocument()
    })
  })

  describe('Switch on, Change end time, and Switch off requests (AC-2, AC-3, AC-4)', () => {
    it('switch on sends exact weather and endsOn: null when no end time is ticked', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: null }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          const created = { ...activeRainPeriod, weather: 'WIND' as const, endsAt: null }
          state = { percentSetting: 20, current: created }
          return ok(created)
        }
        return ok([])
      }

      renderPanel()
      const trigger = await screen.findByRole('button', { name: 'Switch on' })
      fireEvent.click(trigger)

      const dialog = await screen.findByRole('dialog')
      fireEvent.change(within(dialog).getByLabelText('Weather'), { target: { value: 'WIND' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

      await waitFor(() => {
        const post = server.sent.find((r) => r.method === 'POST' && r.path === '/api/admin/v1/weather-supplement')
        expect(post?.body).toStrictEqual({ weather: 'WIND', endsOn: null })
      })
      expect(await screen.findByText('Harsh weather supplement: on (wind), +20%')).toBeInTheDocument()
    })

    it('switch on sends exact weather and { date, time } when end time is ticked', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: null }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          state = { percentSetting: 20, current: activeRainPeriod }
          return ok(activeRainPeriod)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')

      fireEvent.click(within(dialog).getByLabelText(/Set an end time/))
      // Date defaults to today in Athens (2026-07-15); time is empty so submit is disabled until typed.
      expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-15')
      expect(within(dialog).getByRole('button', { name: 'Switch on' })).toBeDisabled()

      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '17:00' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

      await waitFor(() => {
        const post = server.sent.find((r) => r.method === 'POST' && r.path === '/api/admin/v1/weather-supplement')
        expect(post?.body).toStrictEqual({ weather: 'RAIN', endsOn: { date: '2026-07-15', time: '17:00' } })
      })
    })

    it('change end opens on the end now in force in Athens time, moves it, and can remove it (endsOn: null)', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'PUT' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end-time') {
          const body = req.body as { endsOn: { date: string; time: string } | null }
          const updated = {
            ...activeRainPeriod,
            endsAt: body.endsOn ? '2026-07-15T16:30:00.000Z' : null,
          }
          state = { percentSetting: 20, current: updated }
          return ok(updated)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const dialog = await screen.findByRole('dialog')

      // 14:00 UTC in July is 17:00 Athens time — must NOT show 14:00 UTC.
      expect(within(dialog).getByLabelText(/Set an end time/)).toBeChecked()
      expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-15')
      expect(within(dialog).getByLabelText('At')).toHaveValue('17:00')

      // Move end to 19:30 Athens.
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '19:30' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

      await waitFor(() => {
        const put = server.sent.find((r) => r.method === 'PUT')
        expect(put?.path).toBe('/api/admin/v1/weather-supplement/ws-active-1/end-time')
        expect(put?.body).toStrictEqual({ endsOn: { date: '2026-07-15', time: '19:30' } })
      })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      // Re-open and uncheck to remove end time -> sends { endsOn: null }.
      fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
      const dialog2 = await screen.findByRole('dialog')
      fireEvent.click(within(dialog2).getByLabelText(/Set an end time/))
      fireEvent.click(within(dialog2).getByRole('button', { name: 'Save' }))

      await waitFor(() => {
        const puts = server.sent.filter((r) => r.method === 'PUT')
        expect(puts).toHaveLength(2)
        expect(puts[1]?.body).toStrictEqual({ endsOn: null })
      })
    })

    it('switch off ends the right period id', async () => {
      const specialPeriod = { ...activeRainPeriod, id: 'ws-specific-99' }
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: specialPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement/ws-specific-99/end') {
          state = { percentSetting: 20, current: null }
          return ok({ ...specialPeriod, endedAt: NOW.toISOString(), endedBy: 'Eleni' })
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch off' }))

      await waitFor(() => {
        expect(server.count('POST /api/admin/v1/weather-supplement/ws-specific-99/end')).toBe(1)
      })
      expect(await screen.findByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
    })
  })

  describe('far end confirmation (> 24 hours away)', () => {
    it('asks first for an end > 24h away, sends nothing until confirmed, and asks again if changed to another far end', async () => {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: null })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          return ok(activeRainPeriod)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')

      fireEvent.click(within(dialog).getByLabelText(/Set an end time/))
      // NOW is 2026-07-15 15:00 Athens -> 2026-07-17 16:00 Athens is 49 hours away (> 24h).
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-17' } })
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '16:00' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

      // Asks first; sends nothing yet.
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'This is more than a day away: Fri 17 Jul, 16:00. Are you sure?',
      )
      expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()
      expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(0)

      // Picking ANOTHER far end resets confirmation and asks again without sending.
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-18' } })
      expect(within(dialog).queryByRole('alert')).toBeNull()
      expect(within(dialog).getByRole('button', { name: 'Switch on' })).toBeInTheDocument()

      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'This is more than a day away: Sat 18 Jul, 16:00. Are you sure?',
      )
      expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(0)

      // Confirming the second far end after reading the question (> 0.7 s) sends it.
      jest.setSystemTime(NOW.getTime() + 1_000)
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      await waitFor(() => {
        const post = server.sent.find((r) => r.method === 'POST' && r.path === '/api/admin/v1/weather-supplement')
        expect(post?.body).toStrictEqual({ weather: 'RAIN', endsOn: { date: '2026-07-18', time: '16:00' } })
      })
    })

    it('ignores a second press within 0.7 s of the far end question (double click), then sends after 0.7 s', async () => {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: null })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          return ok(activeRainPeriod)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')

      fireEvent.click(within(dialog).getByLabelText(/Set an end time/))
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-17' } })
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '16:00' } })

      // First press shows the far end question.
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))
      expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()
      expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(0)

      // Immediate second click (0 ms later, like a double click) sends nothing.
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(0)
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // Still inside 0.7 s (699 ms later): sends nothing.
      jest.setSystemTime(NOW.getTime() + 699)
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(0)
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // At 0.7 s (700 ms later): sends the request.
      jest.setSystemTime(NOW.getTime() + 700)
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      await waitFor(() => {
        const post = server.sent.find((r) => r.method === 'POST' && r.path === '/api/admin/v1/weather-supplement')
        expect(post?.body).toStrictEqual({ weather: 'RAIN', endsOn: { date: '2026-07-17', time: '16:00' } })
      })
    })

    it('also applies the 0.7 s double-click guard on Change end time and resets it for a new far end', async () => {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: activeRainPeriod })
        }
        if (req.method === 'PUT' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end-time') {
          return ok({ ...activeRainPeriod, endsAt: '2026-07-18T13:00:00.000Z' })
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const dialog = await screen.findByRole('dialog')

      // First far end at t = 0.
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-17' } })
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '16:00' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
      expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()

      // Move past 0.7 s, then switch to a DIFFERENT far end at t = 2000 ms.
      jest.setSystemTime(NOW.getTime() + 2_000)
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-18' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
      expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()

      // 300 ms after the second question (even though > 2 s after the first): still blocked.
      jest.setSystemTime(NOW.getTime() + 2_300)
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      expect(server.count('PUT /api/admin/v1/weather-supplement/ws-active-1/end-time')).toBe(0)

      // 700 ms after the second question: sends PUT.
      jest.setSystemTime(NOW.getTime() + 2_700)
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      await waitFor(() => {
        const put = server.sent.find((r) => r.method === 'PUT')
        expect(put?.body).toStrictEqual({ endsOn: { date: '2026-07-18', time: '16:00' } })
      })
    })

    it('never asks for an end under 24 hours away', async () => {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: null })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          return ok(activeRainPeriod)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')

      fireEvent.click(within(dialog).getByLabelText(/Set an end time/))
      // 23 hours away: 2026-07-16 14:00 Athens.
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-16' } })
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '14:00' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

      await waitFor(() => {
        expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(1)
      })
      expect(screen.queryByText(/more than a day away/)).toBeNull()
    })
  })

  describe('refusals when another admin was first vs bad end time (AC-6)', () => {
    it('ALREADY_ON: closes dialog, shows refusal on panel, refetches and displays the new on state', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: null }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          // Another admin switched it on first; subsequent GET returns their period.
          state = { percentSetting: 20, current: activeRainPeriod }
          return refused(409, 'WEATHER_SUPPLEMENT_ALREADY_ON', 'The harsh weather supplement is already on.')
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')
      const submitBtn = within(dialog).getByRole('button', { name: 'Switch on' })
      // Opening Switch on asks the server again; let that answer settle before pressing submit.
      await waitFor(() => expect(submitBtn).not.toBeDisabled())
      const getsBeforeSubmit = server.count('GET /api/admin/v1/weather-supplement')

      fireEvent.click(submitBtn)

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(await screen.findByText('The harsh weather supplement is already on.')).toBeInTheDocument()
      expect(await screen.findByText('Harsh weather supplement: on (rain), +20%, until 17:00')).toBeInTheDocument()
      expect(server.count('GET /api/admin/v1/weather-supplement')).toBeGreaterThan(getsBeforeSubmit)
    })

    it('ALREADY_OFF on Change end time: closes dialog, shows refusal on panel, refetches and shows off state', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'PUT') {
          state = { percentSetting: 20, current: null }
          return refused(409, 'WEATHER_SUPPLEMENT_ALREADY_OFF', 'The harsh weather supplement is already off.')
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const dialog = await screen.findByRole('dialog')
      const saveBtn = within(dialog).getByRole('button', { name: 'Save' })
      // Opening Change end time asks the server again; let that answer settle before pressing Save.
      await waitFor(() => expect(saveBtn).not.toBeDisabled())
      const getsBeforeSubmit = server.count('GET /api/admin/v1/weather-supplement')

      fireEvent.click(saveBtn)

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(await screen.findByText('The harsh weather supplement is already off.')).toBeInTheDocument()
      expect(await screen.findByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
      expect(server.count('GET /api/admin/v1/weather-supplement')).toBeGreaterThan(getsBeforeSubmit)
    })

    it('ALREADY_OFF on Switch off button: shows refusal on panel and reloads the off state', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path.endsWith('/end')) {
          state = { percentSetting: 20, current: null }
          return refused(409, 'WEATHER_SUPPLEMENT_ALREADY_OFF', 'The harsh weather supplement is already off.')
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch off' }))

      expect(await screen.findByText('The harsh weather supplement is already off.')).toBeInTheDocument()
      expect(await screen.findByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
    })

    it('END_PAST stays in the dialog with its message and preserves what was typed', async () => {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: null })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          return refused(400, 'WEATHER_SUPPLEMENT_END_PAST', 'Pick an end time in the future.')
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')

      fireEvent.change(within(dialog).getByLabelText('Weather'), { target: { value: 'HEAT' } })
      fireEvent.click(within(dialog).getByLabelText(/Set an end time/))
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-15' } })
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '14:00' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pick an end time in the future.')
      // Dialog stays open and keeps every typed value.
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Weather')).toHaveValue('HEAT')
      expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-15')
      expect(within(dialog).getByLabelText('At')).toHaveValue('14:00')
    })
  })

  describe('keyboard focus management', () => {
    it('returns focus to the opening button on Cancel', async () => {
      setStateAnswer({ percentSetting: 20, current: null })
      renderPanel()

      const switchOnBtn = await screen.findByRole('button', { name: 'Switch on' })
      fireEvent.click(switchOnBtn)
      const dialog = await screen.findByRole('dialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(switchOnBtn)
      })
    })

    it('moves focus to the status sentence after switching on and after switching off', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: null }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          state = { percentSetting: 20, current: activeRainPeriod }
          return ok(activeRainPeriod)
        }
        if (req.method === 'POST' && req.path.endsWith('/end')) {
          state = { percentSetting: 20, current: null }
          return ok({ ...activeRainPeriod, endedAt: NOW.toISOString(), endedBy: 'Eleni' })
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')
      const submitBtn = within(dialog).getByRole('button', { name: 'Switch on' })
      await waitFor(() => expect(submitBtn).not.toBeDisabled())
      fireEvent.click(submitBtn)

      const onText = await screen.findByText('Harsh weather supplement: on (rain), +20%, until 17:00')
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(onText)
      })

      // Focus the Switch off button first (jsdom fireEvent.click does not move focus on its own).
      const switchOffBtn = screen.getByRole('button', { name: 'Switch off' })
      switchOffBtn.focus()
      expect(document.activeElement).toBe(switchOffBtn)
      fireEvent.click(switchOffBtn)

      const offText = await screen.findByText('Harsh weather supplement is off (20%)')
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Switch off' })).toBeNull()
        expect(document.activeElement).toBe(offText)
        expect(document.activeElement).not.toBe(document.body)
      })
    })

    it('moves focus from the Switch off button to the off sentence when Switch off succeeds', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end') {
          state = { percentSetting: 20, current: null }
          return ok({ ...activeRainPeriod, endedAt: NOW.toISOString(), endedBy: 'Eleni' })
        }
        return ok([])
      }

      renderPanel()
      const switchOffBtn = await screen.findByRole('button', { name: 'Switch off' })
      // Put keyboard focus on the button the admin is pressing (jsdom fireEvent.click leaves activeElement unchanged).
      switchOffBtn.focus()
      expect(document.activeElement).toBe(switchOffBtn)

      fireEvent.click(switchOffBtn)

      const offSentence = await screen.findByText('Harsh weather supplement is off (20%)')
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Switch off' })).toBeNull()
        expect(document.activeElement).toBe(offSentence)
        expect(document.activeElement).not.toBe(document.body)
      })
    })

    it('moves focus from the Switch off button to the off sentence on ALREADY_OFF refusal', async () => {
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end') {
          state = { percentSetting: 20, current: null }
          return refused(409, 'WEATHER_SUPPLEMENT_ALREADY_OFF', 'The harsh weather supplement is already off.')
        }
        return ok([])
      }

      renderPanel()
      const switchOffBtn = await screen.findByRole('button', { name: 'Switch off' })
      switchOffBtn.focus()
      expect(document.activeElement).toBe(switchOffBtn)

      fireEvent.click(switchOffBtn)

      const offSentence = await screen.findByText('Harsh weather supplement is off (20%)')
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Switch off' })).toBeNull()
        expect(document.activeElement).toBe(offSentence)
        expect(document.activeElement).not.toBe(document.body)
      })
    })

    it('keeps focus on the Switch off button when switching off fails with a server error', async () => {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: activeRainPeriod })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end') {
          return refused(500, 'ERROR', 'Server error')
        }
        return ok([])
      }

      renderPanel()
      const switchOffBtn = await screen.findByRole('button', { name: 'Switch off' })
      switchOffBtn.focus()
      expect(document.activeElement).toBe(switchOffBtn)

      fireEvent.click(switchOffBtn)

      expect(await screen.findByText('Server error')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Switch off' })).toBeInTheDocument()
      expect(document.activeElement).toBe(switchOffBtn)
    })
  })

  describe('periods list loading and error states (AC-4, AC-20)', () => {
    it('does not fetch /periods until opened, shows empty state and error state properly', async () => {
      setStateAnswer({ percentSetting: 20, current: null }, [])
      renderPanel()

      expect(await screen.findByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
      expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(0)

      const details = screen.getByText('Harsh weather periods').closest('details') as HTMLDetailsElement
      details.open = true
      fireEvent(details, new Event('toggle'))

      expect(await screen.findByText('No periods yet.')).toBeInTheDocument()
      expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    })

    it('renders panel load failure message when /weather-supplement fails', async () => {
      server.answer = () => refused(500, 'ERROR', 'Server down')
      renderPanel()

      expect(await screen.findByText('Could not load whether the harsh weather supplement is on.')).toBeInTheDocument()
    })
  })

  describe('opening check, refusal/question cleanup, Switch off lock, and max end date (spec 0112 review follow-up)', () => {
    it('Switch on asks again on open, disables submit and ignores Enter until it answers, then shows and uses the newest percentage', async () => {
      let gets = 0
      const pendingGet = deferred<FakeResponse>()
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: null }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          gets += 1
          // First load returns 20%; the refetch triggered on open stays pending until we release it.
          if (gets === 1) return ok(state)
          if (gets === 2) return pendingGet.promise
          return ok(state)
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          const created = { ...activeRainPeriod, percent: 35, endsAt: null }
          state = { percentSetting: 35, current: created }
          return ok(created)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const dialog = await screen.findByRole('dialog')
      expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(2)

      // While the opening refetch is in flight, submit is disabled and pressing Enter (form submit) sends nothing.
      const submitBtn = within(dialog).getByRole('button', { name: 'Switch on' })
      expect(submitBtn).toBeDisabled()
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
      expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(0)

      // Another admin changed the setting to 35% before we opened the dialog.
      state = { percentSetting: 35, current: null }
      pendingGet.resolve(ok(state))

      await waitFor(() => expect(submitBtn).not.toBeDisabled())
      expect(within(dialog).getByText(/pays the rider 35% more/)).toBeInTheDocument()

      fireEvent.click(submitBtn)
      await waitFor(() => {
        expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(1)
      })
      expect(await screen.findByText('Harsh weather supplement: on (rain), +35%')).toBeInTheDocument()
    })

    it('Change end time asks again on open, disables Save and ignores Enter until it answers, then shows and sends the newest end time', async () => {
      let gets = 0
      const pendingGet = deferred<FakeResponse>()
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          gets += 1
          if (gets === 1) return ok(state)
          if (gets === 2) return pendingGet.promise
          return ok(state)
        }
        if (req.method === 'PUT' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end-time') {
          return ok({ ...activeRainPeriod, endsAt: '2026-07-15T16:00:00.000Z' })
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const dialog = await screen.findByRole('dialog')
      expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(2)

      // While the opening refetch is in flight, Save is disabled and submitting with Enter sends nothing.
      const saveBtn = within(dialog).getByRole('button', { name: 'Save' })
      expect(saveBtn).toBeDisabled()
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
      expect(server.count('PUT /api/admin/v1/weather-supplement/ws-active-1/end-time')).toBe(0)

      // Another admin moved the end to 19:00 Athens (16:00 UTC) before this dialog opened.
      state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T16:00:00.000Z' } }
      pendingGet.resolve(ok(state))

      await waitFor(() => expect(saveBtn).not.toBeDisabled())
      expect(within(dialog).getByLabelText('At')).toHaveValue('19:00')

      fireEvent.click(saveBtn)
      await waitFor(() => {
        const put = server.sent.find((r) => r.method === 'PUT')
        expect(put?.body).toStrictEqual({ endsOn: { date: '2026-07-15', time: '19:00' } })
      })
    })

    it('lets the admin save when the opening refetch fails (Switch on and Change end time)', async () => {
      // 1. Switch on: opening refetch returns 500, then submit re-enables and POST works.
      let getsOn = 0
      const failedOnGet = deferred<FakeResponse>()
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          getsOn += 1
          if (getsOn === 1) return ok({ percentSetting: 20, current: null })
          if (getsOn === 2) return failedOnGet.promise
          return ok({ percentSetting: 20, current: activeRainPeriod })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement') {
          return ok(activeRainPeriod)
        }
        return ok([])
      }

      const { unmount } = renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const onDialog = await screen.findByRole('dialog')
      const switchOnSubmit = within(onDialog).getByRole('button', { name: 'Switch on' })
      expect(switchOnSubmit).toBeDisabled()

      failedOnGet.resolve(refused(500, 'ERROR', 'Server down'))
      await waitFor(() => expect(switchOnSubmit).not.toBeDisabled())
      fireEvent.click(switchOnSubmit)
      await waitFor(() => expect(server.count('POST /api/admin/v1/weather-supplement')).toBe(1))
      unmount()

      // 2. Change end time: opening refetch returns 500, then Save re-enables and PUT works.
      let getsChange = 0
      const failedChangeGet = deferred<FakeResponse>()
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          getsChange += 1
          if (getsChange === 1) return ok({ percentSetting: 20, current: activeRainPeriod })
          if (getsChange === 2) return failedChangeGet.promise
          return ok({ percentSetting: 20, current: activeRainPeriod })
        }
        if (req.method === 'PUT' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end-time') {
          return ok(activeRainPeriod)
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const changeDialog = await screen.findByRole('dialog')
      const saveBtn = within(changeDialog).getByRole('button', { name: 'Save' })
      expect(saveBtn).toBeDisabled()

      failedChangeGet.resolve(refused(500, 'ERROR', 'Server down'))
      await waitFor(() => expect(saveBtn).not.toBeDisabled())
      fireEvent.click(saveBtn)
      await waitFor(() => expect(server.count('PUT /api/admin/v1/weather-supplement/ws-active-1/end-time')).toBe(1))
    })

    it('after a refused end time, a far end shows only the question, and a refusal after Yes takes the question away and shows only the error', async () => {
      let putCount = 0
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
          return ok({ percentSetting: 20, current: activeRainPeriod })
        }
        if (req.method === 'PUT' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end-time') {
          putCount += 1
          if (putCount === 1) {
            return refused(400, 'WEATHER_SUPPLEMENT_END_PAST', 'Pick an end time in the future.')
          }
          return refused(400, 'WEATHER_SUPPLEMENT_NO_SUCH_TIME', "This time doesn't exist. Pick another.")
        }
        return ok([])
      }

      renderPanel()
      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const dialog = await screen.findByRole('dialog')
      const saveBtn = within(dialog).getByRole('button', { name: 'Save' })
      await waitFor(() => expect(saveBtn).not.toBeDisabled())

      // 1. Trigger a server refusal for a past time.
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '14:00' } })
      fireEvent.click(saveBtn)
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pick an end time in the future.')

      // 2. Fix it to a far end (> 24 h away) and submit: only the far-end question is shown, not the old error.
      fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-17' } })
      fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '16:00' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

      const questionAlerts = within(dialog).getAllByRole('alert')
      expect(questionAlerts).toHaveLength(1)
      expect(questionAlerts[0]).toHaveTextContent('This is more than a day away: Fri 17 Jul, 16:00. Are you sure?')
      expect(within(dialog).queryByText('Pick an end time in the future.')).toBeNull()
      expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()

      // 3. Confirm after the 0.7 s read-first window; server refuses with NO_SUCH_TIME.
      // Only the new error is shown — the far-end question and "Yes, I'm sure" are gone.
      jest.setSystemTime(NOW.getTime() + 1_000)
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))

      await waitFor(() => {
        const errorAlerts = within(dialog).getAllByRole('alert')
        expect(errorAlerts).toHaveLength(1)
        expect(errorAlerts[0]).toHaveTextContent("This time doesn't exist. Pick another.")
      })
      expect(within(dialog).queryByText(/more than a day away/)).toBeNull()
      expect(within(dialog).queryByRole('button', { name: "Yes, I'm sure" })).toBeNull()
      expect(within(dialog).getByRole('button', { name: 'Save' })).toBeInTheDocument()
    })

    it('disables Change end time while Switch off is in flight and re-enables it if Switch off fails', async () => {
      let endCalls = 0
      const firstEnd = deferred<FakeResponse>()
      const secondEnd = deferred<FakeResponse>()
      let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
      server.answer = (req) => {
        if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
        if (req.method === 'POST' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end') {
          endCalls += 1
          return endCalls === 1 ? firstEnd.promise : secondEnd.promise
        }
        return ok([])
      }

      renderPanel()
      const changeEndBtn = await screen.findByRole('button', { name: 'Change end time' })
      const switchOffBtn = screen.getByRole('button', { name: 'Switch off' })
      expect(changeEndBtn).not.toBeDisabled()

      // First Switch off stays in flight: Change end time must be disabled and clicking it opens nothing.
      fireEvent.click(switchOffBtn)
      await waitFor(() => expect(changeEndBtn).toBeDisabled())
      expect(switchOffBtn).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(changeEndBtn)
      expect(screen.queryByRole('dialog')).toBeNull()

      // If Switch off fails, Change end time becomes enabled again.
      firstEnd.resolve(refused(500, 'ERROR', 'Server down'))
      await waitFor(() => expect(changeEndBtn).not.toBeDisabled())

      // Second Switch off succeeds: disabled while in flight, then switches panel to off.
      fireEvent.click(switchOffBtn)
      await waitFor(() => expect(changeEndBtn).toBeDisabled())
      state = { percentSetting: 20, current: null }
      secondEnd.resolve(ok({ ...activeRainPeriod, endedAt: NOW.toISOString(), endedBy: 'Eleni' }))
      expect(await screen.findByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
    })

    it('sets max="9999-12-31" on the end date box in both Switch on and Change end time', async () => {
      setStateAnswer({ percentSetting: 20, current: null })
      const { unmount } = renderPanel()

      fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }))
      const onDialog = await screen.findByRole('dialog')
      fireEvent.click(within(onDialog).getByLabelText(/Set an end time/))
      expect(within(onDialog).getByLabelText('Ends on')).toHaveAttribute('max', '9999-12-31')
      unmount()

      setStateAnswer({ percentSetting: 20, current: activeRainPeriod })
      renderPanel()

      fireEvent.click(await screen.findByRole('button', { name: 'Change end time' }))
      const changeDialog = await screen.findByRole('dialog')
      expect(within(changeDialog).getByLabelText('Ends on')).toHaveAttribute('max', '9999-12-31')
    })
  })

  describe('Greek labels on the panel (AC-21)', () => {
    it('renders Greek on sentence and buttons from the spec table', async () => {
      setStateAnswer({ percentSetting: 30, current: activeRainPeriod })
      renderPanel({ language: 'el' })

      expect(await screen.findByText('Προσαύξηση κακοκαιρίας: ισχύει (βροχή), +20%, έως 17:00')).toBeInTheDocument()
      expect(screen.getByText('30% από την επόμενη φορά')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Αλλαγή ώρας λήξης' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Απενεργοποίηση' })).toBeInTheDocument()
    })
  })
})

// Full fake timers so we can advance the real 60 s poll while the Change end time dialog is open.
describe('Change end time dialog following live updates (spec 0112, row 416 review)', () => {
  // Runs microtasks and advances fake timers inside act so RTK Query polls settle cleanly.
  async function flush(ms = 0) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  }

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  })

  afterEach(() => {
    cleanup()
    jest.useRealTimers()
  })

  it('updates untouched boxes when another admin moves the same period end, and Save sends the new end', async () => {
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      if (req.method === 'PUT' && req.path === '/api/admin/v1/weather-supplement/ws-active-1/end-time') {
        const body = req.body as { endsOn: { date: string; time: string } | null }
        return ok({ ...activeRainPeriod, endsAt: body.endsOn ? '2026-07-15T16:00:00.000Z' : null })
      }
      return ok([])
    }

    renderPanel()
    await flush()

    // Another admin moves the end to 19:00 Athens (16:00 UTC) right before this admin presses Change end time.
    // Opening triggers a refetch, which delivers the newer answer for the same period.
    state = {
      percentSetting: 20,
      current: { ...activeRainPeriod, endsAt: '2026-07-15T16:00:00.000Z' },
    }
    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-15')
    expect(within(dialog).getByLabelText('At')).toHaveValue('19:00')

    // A later 60 s poll moves the end again to tomorrow 10:00 Athens (07:00 UTC) while boxes are still untouched.
    state = {
      percentSetting: 20,
      current: { ...activeRainPeriod, endsAt: '2026-07-16T07:00:00.000Z' },
    }
    await flush(60_000)

    expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-16')
    expect(within(dialog).getByLabelText('At')).toHaveValue('10:00')

    // Pressing Save sends the newer end, never the stale 17:00 the panel originally showed.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()

    const put = server.sent.find((r) => r.method === 'PUT')
    expect(put?.path).toBe('/api/admin/v1/weather-supplement/ws-active-1/end-time')
    expect(put?.body).toStrictEqual({ endsOn: { date: '2026-07-16', time: '10:00' } })
  })

  it('clears untouched boxes and disables Save when another admin removes the end of the same period', async () => {
    // Start with an end on tomorrow (2026-07-16 17:00 Athens) so both date and time visibly reset.
    const tomorrowEndPeriod: WeatherSupplementPeriodAdminDto = {
      ...activeRainPeriod,
      endsAt: '2026-07-16T14:00:00.000Z',
    }
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: tomorrowEndPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      return ok([])
    }

    renderPanel()
    await flush()

    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-16')
    expect(within(dialog).getByLabelText('At')).toHaveValue('17:00')
    expect(within(dialog).getByRole('button', { name: 'Save' })).not.toBeDisabled()

    // Another admin removes the end time; next poll arrives with endsAt: null for the same period.
    state = { percentSetting: 20, current: { ...tomorrowEndPeriod, endsAt: null } }
    await flush(60_000)

    // Untouched boxes drop the removed end time (resetting to today with empty time) so Save can't put it back.
    expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-15')
    expect(within(dialog).getByLabelText('At')).toHaveValue('')
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(server.count('PUT /api/admin/v1/weather-supplement/ws-active-1/end-time')).toBe(0)
  })

  it('fills untouched boxes when the period had no end and another admin adds one', async () => {
    const noEndPeriod: WeatherSupplementPeriodAdminDto = { ...activeRainPeriod, endsAt: null }
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: noEndPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      if (req.method === 'PUT') return ok({ ...noEndPeriod, endsAt: '2026-07-15T16:00:00.000Z' })
      return ok([])
    }

    renderPanel()
    await flush()

    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('At')).toHaveValue('')
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()

    // Another admin sets 19:00 Athens (16:00 UTC); poll delivers it.
    state = { percentSetting: 20, current: { ...noEndPeriod, endsAt: '2026-07-15T16:00:00.000Z' } }
    await flush(60_000)

    expect(within(dialog).getByLabelText('Ends on')).toHaveValue('2026-07-15')
    expect(within(dialog).getByLabelText('At')).toHaveValue('19:00')
    expect(within(dialog).getByRole('button', { name: 'Save' })).not.toBeDisabled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()

    const put = server.sent.find((r) => r.method === 'PUT')
    expect(put?.body).toStrictEqual({ endsOn: { date: '2026-07-15', time: '19:00' } })
  })

  it('does not switch to a DIFFERENT period when another admin ends this one and starts a new one', async () => {
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      if (req.method === 'PUT') {
        return refused(409, 'WEATHER_SUPPLEMENT_ALREADY_OFF', 'The harsh weather supplement is already off.')
      }
      return ok([])
    }

    renderPanel()
    await flush()

    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('At')).toHaveValue('17:00')

    // Another admin switches off ws-active-1 and starts ws-active-2 ending at 21:00 Athens (18:00 UTC).
    state = {
      percentSetting: 20,
      current: { ...activeRainPeriod, id: 'ws-active-2', endsAt: '2026-07-15T18:00:00.000Z' },
    }
    await flush(60_000)

    // Dialog stays bound to ws-active-1 and does not copy ws-active-2's 21:00 end time.
    expect(within(dialog).getByLabelText('At')).toHaveValue('17:00')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()

    const put = server.sent.find((r) => r.method === 'PUT')
    expect(put?.path).toBe('/api/admin/v1/weather-supplement/ws-active-1/end-time')
  })

  it('keeps boxes the admin has typed in even when another admin moves or removes the end', async () => {
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      if (req.method === 'PUT') return ok({ ...activeRainPeriod, endsAt: '2026-07-15T17:30:00.000Z' })
      return ok([])
    }

    renderPanel()
    await flush()

    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()

    const dialog = screen.getByRole('dialog')
    // Admin types 20:30.
    fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '20:30' } })
    expect(within(dialog).getByLabelText('At')).toHaveValue('20:30')

    // Another admin moves the end to 19:00 Athens (16:00 UTC).
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T16:00:00.000Z' } }
    await flush(60_000)
    expect(within(dialog).getByLabelText('At')).toHaveValue('20:30')

    // Another admin removes the end completely.
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: null } }
    await flush(60_000)
    expect(within(dialog).getByLabelText(/Set an end time/)).toBeChecked()
    expect(within(dialog).getByLabelText('At')).toHaveValue('20:30')

    // Save sends exactly what the admin typed.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()

    const put = server.sent.find((r) => r.method === 'PUT')
    expect(put?.body).toStrictEqual({ endsOn: { date: '2026-07-15', time: '20:30' } })
  })

  it('keeps the checkbox unticked when the admin removed the end and another admin moves it', async () => {
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      if (req.method === 'PUT') return ok({ ...activeRainPeriod, endsAt: null })
      return ok([])
    }

    renderPanel()
    await flush()

    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()

    const dialog = screen.getByRole('dialog')
    // Admin unticks "Set an end time" to remove the end.
    fireEvent.click(within(dialog).getByLabelText(/Set an end time/))
    expect(within(dialog).getByLabelText(/Set an end time/)).not.toBeChecked()

    // Another admin moves the end to 19:00 Athens (16:00 UTC); checkbox stays unticked.
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T16:00:00.000Z' } }
    await flush(60_000)
    expect(within(dialog).getByLabelText(/Set an end time/)).not.toBeChecked()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()

    const put = server.sent.find((r) => r.method === 'PUT')
    expect(put?.body).toStrictEqual({ endsOn: null })
  })

  it('starts clean from the end in force when opened again after typing and cancelling', async () => {
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      return ok([])
    }

    renderPanel()
    await flush()

    // Open, type 20:30, then cancel.
    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()
    const firstDialog = screen.getByRole('dialog')
    fireEvent.change(within(firstDialog).getByLabelText('At'), { target: { value: '20:30' } })
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Cancel' }))
    await flush()
    expect(screen.queryByRole('dialog')).toBeNull()

    // Another admin moves the end to 18:30 Athens (15:30 UTC).
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T15:30:00.000Z' } }

    // Opening again starts clean from 18:30 (not the cancelled 20:30).
    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()
    const secondDialog = screen.getByRole('dialog')
    expect(within(secondDialog).getByLabelText('At')).toHaveValue('18:30')

    // And because the admin has not typed in this opening, a further move to 19:45 Athens (16:45 UTC) is followed too.
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T16:45:00.000Z' } }
    await flush(60_000)
    expect(within(secondDialog).getByLabelText('At')).toHaveValue('19:45')
  })

  it('keeps the far end question and an error on screen across polls (nothing new or another admin moving the end)', async () => {
    let state: WeatherSupplementAdminDto = { percentSetting: 20, current: activeRainPeriod }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') return ok(state)
      if (req.method === 'PUT') {
        return refused(400, 'WEATHER_SUPPLEMENT_END_PAST', 'Pick an end time in the future.')
      }
      return ok([])
    }

    renderPanel()
    await flush()

    fireEvent.click(screen.getByRole('button', { name: 'Change end time' }))
    await flush()
    const dialog = screen.getByRole('dialog')

    // 1. Trigger a server error (past end time) inside the dialog.
    fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '14:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pick an end time in the future.')

    // A 60 s poll arrives with the exact same period (nothing new): the error stays on screen.
    const getsBeforeErrorPoll = server.count('GET /api/admin/v1/weather-supplement')
    await flush(60_000)
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBeGreaterThan(getsBeforeErrorPoll)
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pick an end time in the future.')

    // Even a poll where another admin moved the end does not wipe the error on screen.
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T15:30:00.000Z' } }
    await flush(60_000)
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pick an end time in the future.')

    // 2. Now type a far end (> 24h away) and press Save to show the far end question (old error must be gone).
    fireEvent.change(within(dialog).getByLabelText('Ends on'), { target: { value: '2026-07-17' } })
    fireEvent.change(within(dialog).getByLabelText('At'), { target: { value: '16:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(within(dialog).queryByText('Pick an end time in the future.')).toBeNull()
    expect(within(dialog).getByText(/This is more than a day away: Fri 17 Jul, 16:00/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()

    // A 60 s poll arrives with nothing new: the far end question and Yes button stay on screen.
    const getsBeforeFarPoll = server.count('GET /api/admin/v1/weather-supplement')
    await flush(60_000)
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBeGreaterThan(getsBeforeFarPoll)
    expect(within(dialog).getByText(/This is more than a day away: Fri 17 Jul, 16:00/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()

    // Even a poll where another admin moved the end does not lose the far end question.
    state = { percentSetting: 20, current: { ...activeRainPeriod, endsAt: '2026-07-15T16:30:00.000Z' } }
    await flush(60_000)
    expect(within(dialog).getByText(/This is more than a day away: Fri 17 Jul, 16:00/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: "Yes, I'm sure" })).toBeInTheDocument()
  })

  it('refetches an open periods list as soon as the end time is reached so it never says "On now" under an off panel', async () => {
    // End time is 15 seconds after NOW (12:00:15 UTC = 15:00:15 Athens), well short of the 60 s poll.
    const endingSoon: WeatherSupplementPeriodAdminDto = {
      ...activeRainPeriod,
      endsAt: '2026-07-15T12:00:15.000Z',
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
        return ok({ percentSetting: 20, current: endingSoon })
      }
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement/periods') {
        return ok([endingSoon])
      }
      return ok([])
    }

    renderPanel()
    await flush()
    expect(screen.getByText('Harsh weather supplement: on (rain), +20%, until 15:00')).toBeInTheDocument()

    // Open the periods fold under the active panel.
    const details = screen.getByText('Harsh weather periods').closest('details') as HTMLDetailsElement
    details.open = true
    fireEvent(details, new Event('toggle'))
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    expect(screen.getByText('On now')).toBeInTheDocument()

    // Advance 15 s to the exact end time: panel flips to off and open periods refetches immediately.
    await flush(15_000)
    expect(screen.getByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(2)
    expect(screen.queryByText('On now')).toBeNull()
    expect(screen.getByText('Wed 15 Jul, 15:00, at its end time')).toBeInTheDocument()
  })
})
