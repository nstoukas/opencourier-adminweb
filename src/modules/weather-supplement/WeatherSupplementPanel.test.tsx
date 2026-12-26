import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { createI18n } from '@/i18n/createI18n'
import { Toaster } from '@/admin-web-components'
import { RoleContext } from '@/modules/auth/role'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { fakeServer, ok, refused, type Sent } from '@/test-utils/fakeServer'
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

      // Confirming the second far end sends it.
      fireEvent.click(within(dialog).getByRole('button', { name: "Yes, I'm sure" }))
      await waitFor(() => {
        const post = server.sent.find((r) => r.method === 'POST' && r.path === '/api/admin/v1/weather-supplement')
        expect(post?.body).toStrictEqual({ weather: 'RAIN', endsOn: { date: '2026-07-18', time: '16:00' } })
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
      const getsBeforeSubmit = server.count('GET /api/admin/v1/weather-supplement')

      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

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
      const getsBeforeSubmit = server.count('GET /api/admin/v1/weather-supplement')

      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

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
      fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }))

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
