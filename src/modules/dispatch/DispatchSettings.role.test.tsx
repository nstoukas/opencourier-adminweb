// Spec 0108 (AC-8): the board and the menu's co-op name come from the dispatch settings, never the full settings.
import { askedFor, showAs } from '../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../test-utils/listPages'
import React from 'react'
import { screen } from '@testing-library/react'
import BoardRoute from '../../pages'
import { useCoopName } from '../../components/layouts/AdminSidebar'

jest.mock('next/dynamic', () => () => () => null)

beforeEach(() => {
  resetListPages()
  router.pathname = '/'
  server.answers['config.getDispatchSettings'] = () => ({ coopName: 'Volos Couriers', region: null })
})
afterEach(() => jest.useRealTimers())

describe.each(['DISPATCHER', 'ADMIN'] as const)('the settings %s’s dispatch pages read (AC-8)', (role) => {
  it('the board asks for the dispatch settings and not the full ones', async () => {
    await showAs(role, BoardRoute)
    await pass()
    expect(askedFor()).toContain('config.getDispatchSettings')
    expect(askedFor()).not.toContain('config.getInstanceConfig')
  })

  it('the co-op’s name in the menu comes from them', async () => {
    const Name = () => <p>{useCoopName()}</p>
    await showAs(role, Name)
    await pass()
    expect(screen.getByText('Volos Couriers')).toBeInTheDocument()
    expect(askedFor()).not.toContain('config.getInstanceConfig')
  })
})
