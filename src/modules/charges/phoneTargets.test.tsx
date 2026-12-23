/**
 * Spec 0103, AC-23: on a phone every button, tick box row and box that is typed in is at least 48 px high, in the
 * dialogs too. jsdom lays nothing out, so the page's own classes are built with the app's Tailwind and the rules that
 * hold on a 390 px screen are read off each element.
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import postcss from 'postcss'
import { makeStore } from '@/redux/store'
import { PageHeader } from '@/components/layouts/PageHeader'
import type { PartnerBillDto, PartnerChargeBilledLineDto, ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { ShiftSlotDialog } from '@/modules/shift-slots/ShiftSlotDialog'
import { RemoveShiftSlotDialog } from '@/modules/shift-slots/RemoveShiftSlotDialog'
import { ShiftSlotHistoryDialog } from '@/modules/shift-slots/ShiftSlotHistoryDialog'
import { MarkBilledDialog } from './MarkBilledDialog'
import { UndoBillDialog } from './UndoBillDialog'

const mockChanges = jest.fn()
const mockMutation = () => [jest.fn(), { isLoading: false }]

jest.mock('../../api/shiftSlotApi', () => ({
  ...jest.requireActual('../../api/shiftSlotApi'),
  useCreateShiftSlotMutation: () => mockMutation(),
  useUpdateShiftSlotMutation: () => mockMutation(),
  useRemoveShiftSlotMutation: () => mockMutation(),
  useGetShiftSlotChangesQuery: () => mockChanges(),
}))
jest.mock('../../api/partnerChargeApi', () => ({
  ...jest.requireActual('../../api/partnerChargeApi'),
  useCreatePartnerBillMutation: () => mockMutation(),
  useUndoPartnerBillMutation: () => mockMutation(),
}))
jest.mock('../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

const PHONE = 390

// The value, or a failed test that says it is missing.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('an element or item the test needs is missing')
  return value
}

// The utilities of every class on the page, as the app's own Tailwind writes them.
async function stylesOfPage() {
  const tailwind = require('tailwindcss')
  const config = require('../../tailwind-config/admin.tailwind.config')
  const raw = Array.from(document.querySelectorAll('*'), (el) => el.getAttribute('class') ?? '').join(' ')
  const result = await postcss([
    tailwind({ ...(config.default ?? config), content: [{ raw, extension: 'html' }] }),
  ]).process('@tailwind utilities;', { from: undefined })
  return result.root as postcss.Root
}

// jsdom cannot read Tailwind's escaped class names inside :is(), so each is turned back into an attribute selector,
// and :is(a, b) into the two selectors it stands for.
function matchesSelector(element: Element, selector: string): boolean {
  const plain = selector.replace(/\.((?:\\[0-9a-f]+ ?|\\.|[\w-])+)/g, (_, name: string) => {
    const unescaped = name.replace(/\\([0-9a-f]+) ?|\\(.)/g, (__, hex, one) =>
      hex ? String.fromCodePoint(parseInt(hex, 16)) : one,
    )
    return `[class~="${unescaped}"]`
  })
  const is = / :is\(([^()]*)\)$/.exec(plain)
  const each = is ? present(is[1]).split(',').map((one) => `${plain.slice(0, is.index)} ${one.trim()}`) : [plain]
  try {
    return each.some((one) => element.matches(one))
  } catch {
    return false // a pseudo element jsdom does not know
  }
}

// The rules that hold on a screen of this width and match the element.
function eachRuleOn(root: postcss.Root, element: Element, width: number, visit: (rule: postcss.Rule) => void) {
  root.walkRules((rule) => {
    for (let parent: any = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
      if (parent.type !== 'atrule') continue
      if (parent.name !== 'media') return
      const min = /min-width:\s*(\d+)px/.exec(parent.params)
      if (!min) return
      const wideEnough = width >= Number(min[1])
      if (parent.params.startsWith('not all') ? wideEnough : !wideEnough) return
    }
    if (matchesSelector(element, rule.selector)) visit(rule)
  })
}

// The height in px an element is given on a screen of this width (0 when none is given).
function heightOf(root: postcss.Root, element: Element, width: number): number {
  let height = 0
  eachRuleOn(root, element, width, (rule) => {
    rule.walkDecls(/^(min-height|height)$/, (decl) => {
      const value = /^([\d.]+)(px|rem)$/.exec(decl.value)
      if (value) height = Math.max(height, Number(value[1]) * (value[2] === 'rem' ? 16 : 1))
    })
  })
  return height
}

// Every button and typed-in box in the dialog. A tick box is measured by its row, in its own test.
const targets = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll('button:not([role="checkbox"]), input:not([type="hidden"]), textarea, select'))

const nameOf = (el: Element) =>
  `${el.tagName.toLowerCase()} ${el.getAttribute('id') ?? el.textContent?.trim() ?? ''}`.trim()

async function tooSmall(elements: Element[]) {
  const root = await stylesOfPage()
  return elements.filter((el) => heightOf(root, el, PHONE) < 48).map(nameOf)
}

const slot: ShiftSlotAdminDto = {
  id: 'slot-fri',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 6,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  removedAt: null,
}

const line: PartnerChargeBilledLineDto = {
  id: 'charge-1',
  createdAt: '2026-11-18T10:00:00Z',
  happenedAt: '2026-11-18T10:00:00Z',
  reason: 'WAITING',
  waitMinutes: 10,
  removalLabel: null,
  amount: 1000,
  currencyCode: 'EUR',
  deliveryId: 'del-111111111111',
  orderReference: 'ORD-1',
  billId: null,
  bill: null,
}

const bill: PartnerBillDto = {
  id: 'bill-1',
  month: '2026-11',
  reference: 'ΤΠΥ 41',
  createdAt: '2026-11-18T12:05:00Z',
  billedByLabel: 'admin@coop.gr',
  lineCount: 1,
  totals: [{ currencyCode: 'EUR', amount: 1000 }],
  undoneAt: null,
  undoneByLabel: null,
  undoReason: null,
  chargeIds: ['charge-1'],
}

const inStore = (ui: React.ReactElement) => render(<Provider store={makeStore()}>{ui}</Provider>)
const noop = () => {}

describe('phone targets in the shift and charges dialogs (spec 0103, AC-23)', () => {
  beforeEach(() => {
    mockChanges.mockReturnValue({ currentData: [], data: [], isFetching: false, refetch: jest.fn() })
  })

  it('the slot dialog: the day, the three boxes, Cancel, Add and the close button', async () => {
    inStore(
      <ShiftSlotDialog open slot={null} onOpenChange={noop} returnFocusTo={{ current: null }} />,
    )
    const found = targets(screen.getByRole('dialog'))
    expect(found).toHaveLength(7)
    expect(await tooSmall(found)).toEqual([])
  })

  it('the remove slot dialog: both buttons', async () => {
    inStore(<RemoveShiftSlotDialog slot={slot} onClose={noop} onCloseAutoFocus={noop} />)
    const found = targets(screen.getByRole('alertdialog'))
    expect(found).toHaveLength(2)
    expect(await tooSmall(found)).toEqual([])
  })

  it('the history dialog: the close button, 48 px wide too', async () => {
    inStore(<ShiftSlotHistoryDialog slot={slot} onClose={noop} onCloseAutoFocus={noop} />)
    const close = within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' })
    expect(await tooSmall([close])).toEqual([])
    expect(close.className.split(' ')).toContain('max-md:size-12')
  })

  it('the history dialog that failed: Try again', async () => {
    mockChanges.mockReturnValue({ error: { statusCode: 500 }, isFetching: false, refetch: jest.fn() })
    inStore(<ShiftSlotHistoryDialog slot={slot} onClose={noop} onCloseAutoFocus={noop} />)
    const retry = screen.getByRole('button', { name: 'Try again' })
    expect(await tooSmall([retry])).toEqual([])
  })

  it('the mark as billed dialog: the invoice box, Cancel, Confirm and the close button', async () => {
    inStore(
      <MarkBilledDialog
        open
        partnerId="partner-1"
        month="2026-11"
        unbilled={[line]}
        onOpenChange={noop}
        onCloseAutoFocus={noop}
      />,
    )
    const found = targets(screen.getByRole('dialog'))
    expect(found).toHaveLength(4)
    expect(await tooSmall(found)).toEqual([])
  })

  it('the mark as billed dialog: a tick box row is at least 48 px (two lines of 20 px and the padding)', async () => {
    inStore(
      <MarkBilledDialog
        open
        partnerId="partner-1"
        month="2026-11"
        unbilled={[line]}
        onOpenChange={noop}
        onCloseAutoFocus={noop}
      />,
    )
    const label = present(present(screen.getByRole('checkbox').parentElement).querySelector('label'))
    const root = await stylesOfPage()
    const paddingAt = (width: number) => {
      let padding = 0
      eachRuleOn(root, label, width, (rule) => {
        rule.walkDecls(/^padding-(top|bottom)$/, (decl) => {
          padding += parseFloat(decl.value) * (decl.value.endsWith('rem') ? 16 : 1)
        })
      })
      return padding
    }
    // text-sm is 20 px a line, and the row holds the time and order, then the reason under them.
    expect(label.querySelector('.block')).not.toBeNull()
    expect(2 * 20 + paddingAt(PHONE)).toBeGreaterThanOrEqual(48)
    // The extra padding is for the phone only.
    expect(paddingAt(1280)).toBeLessThan(paddingAt(PHONE))
  })

  it('the undo dialog: the reason box, Cancel and Undo', async () => {
    inStore(<UndoBillDialog bill={bill} onClose={noop} onCloseAutoFocus={noop} />)
    const found = targets(screen.getByRole('alertdialog'))
    expect(found).toHaveLength(3)
    expect(await tooSmall(found)).toEqual([])
  })

  it('the head of a page: a button and a link in its action are 48 px on a phone, not on a desk', async () => {
    render(
      <PageHeader
        title="Charges"
        action={
          <>
            <button type="button">Mark as billed</button>
            <a href="/x">Download CSV</a>
          </>
        }
      />,
    )
    const found = [screen.getByRole('button'), screen.getByRole('link')]
    expect(await tooSmall(found)).toEqual([])
    const root = await stylesOfPage()
    expect(found.map((el) => heightOf(root, el, 1280))).toEqual([0, 0])
  })
})
