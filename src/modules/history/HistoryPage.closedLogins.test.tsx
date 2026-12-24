// Spec 0108 (AC-12): the History page's picker lists dispatchers and closed logins too, and marks the closed ones.
import { showAs } from '../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../test-utils/listPages'
import { fireEvent, screen } from '@testing-library/react'
import HistoryRoute from '../../pages/history'

beforeEach(() => {
  resetListPages()
  router.pathname = '/history'
  server.answers['adminHistory.getAdmins'] = () => [
    { id: 'u1', label: 'Eleni', closedAt: null },
    { id: 'u2', label: 'Nikos', closedAt: '2026-12-01T10:00:00.000Z' },
  ]
  server.answers['adminHistory.getHistory'] = () => ({ events: [], pagination: { totalItems: 0, page: 1, perPage: 50, totalPages: 0 } })
})
afterEach(() => jest.useRealTimers())

async function names(language: 'en' | 'el') {
  await showAs('ADMIN', HistoryRoute, language)
  await pass()
  // Radix opens a Select from the keyboard.
  fireEvent.keyDown(screen.getAllByRole('combobox')[0] as HTMLElement, { key: 'ArrowDown' })
  await pass()
  return screen.getAllByRole('option').map((option) => option.textContent)
}

describe('the History picker (AC-12)', () => {
  it('marks the closed login and only that one', async () => {
    expect(await names('en')).toEqual(['Everyone', 'Eleni', 'Nikos (closed)'])
  })

  it('marks it in Greek too', async () => {
    const [, open, closed] = await names('el')
    expect(open).toBe('Eleni')
    expect(closed).toMatch(/^Nikos \(.*[α-ωά-ώ].*\)$/)
  })
})
