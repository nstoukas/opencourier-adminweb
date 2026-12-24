// Row 393: Escape closes an open list first and the dialog next. The real Radix Select and Dialog: no jest.mock of
// either. Each test has its own timeout, because with two copies of Radix's focus trap the two fight over the focus.
import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { EnumDeliveryStatus } from '../../../shared-types'
import type { DeliveryAdminDto } from '../../../backend-admin-sdk'
import { AssignCourierCell } from './AssignCourierCell'
import { ReassignCourierDialog } from './ReassignCourierDialog'

const mockMutation = () => [jest.fn(), { isLoading: false }]
jest.mock('../../../api/deliveriesApi', () => ({
  useAssignDeliveryToCourierMutation: () => mockMutation(),
  useReassignDeliveryMutation: () => mockMutation(),
}))
jest.mock('../../../api/couriersApi', () => ({
  useGetAllCouriersQuery: () => ({
    data: [
      { id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos', phoneNumber: '+306911111111' },
      { id: 'c2', firstName: 'Eleni', lastName: 'Georgiou', phoneNumber: '+306922222222' },
    ],
    isLoading: false,
  }),
}))
jest.mock('../../../api/configApi', () => ({
  useGetDispatchSettingsQuery: () => ({
    data: { reassignmentPayoutPolicies: { FULL: 100, HALF: 50 }, reassignmentPayoutDefaultPolicy: 'HALF' },
    isLoading: false,
  }),
}))
jest.mock('../../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({}) }))

// The fight is a loop that never yields, so Jest's timeout cannot end it. This ends it: past a number of focus moves no
// test needs, focus() does nothing more, and the test fails.
const realFocus = HTMLElement.prototype.focus
let focusMoves = 0
beforeEach(() => {
  focusMoves = 0
  HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    if (++focusMoves <= 300) realFocus.call(this, options)
  }
})
afterEach(() => {
  HTMLElement.prototype.focus = realFocus
  expect(focusMoves).toBeLessThanOrEqual(300)
})

const delivery = (status: EnumDeliveryStatus, courierId: string | null) =>
  ({
    id: 'delivery-000001',
    status,
    courierId,
    totalCompensation: 800,
    currencyCode: 'EUR',
    createdAt: new Date(),
  }) as unknown as DeliveryAdminDto

const show = (node: React.ReactNode) =>
  render(<I18nextProvider i18n={createI18n('en')}>{node}</I18nextProvider>)

const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
// Radix moves the focus in a timeout.
const tick = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)))
const dialog = () => screen.queryByRole('dialog', { hidden: true })
const list = () => screen.queryByRole('listbox')

async function openList(box: HTMLElement) {
  act(() => box.focus())
  fireEvent.keyDown(box, { key: 'ArrowDown' })
  await screen.findByRole('listbox')
  await tick()
  // The keyboard is inside the list.
  expect(list()?.contains(document.activeElement)).toBe(true)
}

async function escapeClosesTheListOnly(box: HTMLElement) {
  escape()
  await tick()
  expect(list()).toBeNull()
  expect(dialog()).not.toBeNull()
  expect(document.activeElement).toBe(box)
}

async function escapeClosesTheDialog() {
  escape()
  await waitFor(() => expect(dialog()).toBeNull())
}

const openAssign = async () => {
  show(<AssignCourierCell delivery={delivery(EnumDeliveryStatus.ASSIGNING_COURIER, null)} />)
  fireEvent.click(screen.getByRole('button'))
  await tick()
  return screen.getByRole('combobox')
}
const openReassign = async () => {
  show(<ReassignCourierDialog delivery={delivery(EnumDeliveryStatus.DISPATCHED, 'c1')} />)
  fireEvent.click(screen.getByRole('button', { name: /reassign/i }))
  await tick()
  return screen.getAllByRole('combobox')
}

describe('Escape in a dialog with a list (row 393)', () => {
  it('Assign: the first Escape closes the rider list, the second the dialog', async () => {
    const box = await openAssign()
    await openList(box)
    await escapeClosesTheListOnly(box)
    await escapeClosesTheDialog()
  }, 8000)

  it('Assign: a rider already chosen is still chosen after that first Escape', async () => {
    const box = await openAssign()
    await openList(box)
    fireEvent.keyDown(screen.getByRole('option', { name: /Eleni Georgiou/ }), { key: 'Enter' })
    await tick()
    expect(box).toHaveTextContent('Eleni Georgiou')

    await openList(box)
    await escapeClosesTheListOnly(box)
    expect(box).toHaveTextContent('Eleni Georgiou')
  }, 8000)

  it.each([
    ['rider', 0],
    ['payout policy', 1],
  ])('Reassign, the %s list: the first Escape closes it, the second the dialog', async (_which, index) => {
    const box = (await openReassign())[index] as HTMLElement
    await openList(box)
    await escapeClosesTheListOnly(box)
    await escapeClosesTheDialog()
  }, 8000)
})

// The browser's bundle gets the same one copy from next.config.js, which no Jest run goes through.
describe('one copy of the two Radix packages (row 393)', () => {
  const NAMES = ['@radix-ui/react-dismissable-layer', '@radix-ui/react-focus-scope']
  const oneCopy: Record<string, string> = require('../../../../radixOneCopy')

  it('next.config.js aliases exactly these two names to the folders radixOneCopy.js gives', () => {
    const nextConfig = require('../../../../next.config')
    const config = nextConfig.webpack({ resolve: { alias: {} } })
    expect(config.resolve.alias).toEqual({
      '@radix-ui/react-dismissable-layer$': oneCopy[NAMES[0] as string],
      '@radix-ui/react-focus-scope$': oneCopy[NAMES[1] as string],
    })
    for (const name of NAMES) expect(oneCopy[name]).toMatch(new RegExp(`node_modules/${name}$`))
  })

  // next/jest cannot be loaded inside a test, so the file is read. The Escape tests above are what prove the mapping.
  it('jest.config.js maps from the same list', () => {
    const source = require('fs').readFileSync(require('path').join(__dirname, '../../../../jest.config.js'), 'utf8')
    expect(source).toContain("require('./radixOneCopy')")
    expect(source).toContain('Object.entries(radixOneCopy).map(([name, folder]) => [`^${name}$`, folder])')
  })
})
