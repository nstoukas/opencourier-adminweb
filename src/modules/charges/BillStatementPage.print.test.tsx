/**
 * Spec 0103, AC-19 and AC-21: what the bill looks like on paper and on a phone. jsdom lays nothing out, so the page's
 * own classes are built with the app's Tailwind and the rules that hold for a screen or for paper are read off each
 * element.
 */
import React from 'react'
import { render } from '@testing-library/react'
import postcss from 'postcss'
import type { PartnerBillStatementDto } from '@/backend-admin-sdk'
import { BillStatementPage } from './BillStatementPage'

jest.mock('next/router', () => ({ useRouter: () => ({ query: { billId: 'bill-1' }, isReady: true }) }))
jest.mock('../../components/layouts/AdminSidebar', () => ({ useCoopName: () => 'Συνεταιρισμός' }))

const mockStatement: PartnerBillStatementDto = {
  partner: { name: 'Nosh', pickupAddress: 'Ιάσονος 42, Βόλος' },
  month: '2026-11',
  bill: {
    id: 'bill-1',
    month: '2026-11',
    reference: 'ΤΠΥ 41',
    createdAt: '2026-11-18T12:05:00Z',
    billedByLabel: 'admin@coop.gr',
    lineCount: 1,
    totals: [{ currencyCode: 'EUR', amount: 1240 }],
    undoneAt: '2026-11-19T12:05:00Z',
    undoneByLabel: 'admin@coop.gr',
    undoReason: 'λάθος',
    chargeIds: ['c-1'],
  },
  lines: [
    {
      id: 'c-1',
      createdAt: '2026-11-10T10:00:00Z',
      happenedAt: '2026-11-10T08:00:00Z',
      reason: 'WAITING',
      waitMinutes: 9,
      removalLabel: null,
      amount: 1240,
      currencyCode: 'EUR',
      deliveryId: 'del-111111111111',
      orderReference: 'ORD-1',
    },
  ],
  totals: [{ currencyCode: 'EUR', amount: 1240 }],
}

jest.mock('../../api/partnerChargeApi', () => ({
  useGetPartnerBillStatementQuery: () => ({ currentData: mockStatement, isFetching: false, refetch: jest.fn() }),
}))

type Media = { paper: boolean; width: number }

async function stylesOfPage() {
  const tailwind = require('tailwindcss')
  const config = require('../../tailwind-config/admin.tailwind.config')
  const raw = Array.from(document.querySelectorAll('*'), (el) => el.getAttribute('class') ?? '').join(' ')
  const result = await postcss([
    tailwind({ ...(config.default ?? config), content: [{ raw, extension: 'html' }] }),
  ]).process('@tailwind utilities;', { from: undefined })
  return result.root as postcss.Root
}

function holds(params: string, { paper, width }: Media): boolean {
  if (params === 'print') return paper
  const min = /min-width:\s*(\d+)px/.exec(params)
  if (!min) return false
  const wideEnough = width >= Number(min[1])
  return params.startsWith('not all') ? !wideEnough : wideEnough
}

// What the classes of one element come to in this medium: each property with the last value declared for it (all the
// selectors here are a single class, or a pseudo class that does not match).
function styleOf(root: postcss.Root, element: Element, media: Media): Record<string, string> {
  const style: Record<string, string> = {}
  const classes = new Set((element.getAttribute('class') ?? '').split(/\s+/))
  root.walkRules((rule) => {
    for (let parent: any = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
      if (parent.type === 'atrule' && (parent.name !== 'media' || !holds(parent.params, media))) return
    }
    const name = rule.selector.slice(1).replace(/\\(.)/g, '$1')
    if (!classes.has(name)) return
    rule.walkDecls((decl) => {
      if (decl.prop === 'padding') {
        for (const side of ['top', 'right', 'bottom', 'left']) style[`padding-${side}`] = decl.value
      } else style[decl.prop] = decl.value
    })
  })
  return style
}

// Drops what changes nothing: a zero that is the default anyway, grid placing outside a grid, padding on a table row.
function meaningful(style: Record<string, string>, element: Element) {
  const out: Record<string, string> = {}
  for (const [prop, value] of Object.entries(style)) {
    if (/^(padding-|border-width$)/.test(prop) && parseFloat(value) === 0) continue
    if (/^(grid-|column-gap$)/.test(prop) && style.display !== 'grid') continue
    if (prop.startsWith('padding-') && style.display === 'table-row') continue
    if (prop.startsWith('grid-') && element.tagName === 'TD') continue
    out[prop] = value
  }
  return out
}

const describeNode = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`

const PHONE = { paper: false, width: 390 }
const DESK_PAPER = { paper: true, width: 1280 }
const PHONE_PAPER = { paper: true, width: 390 }

// The value, or a failed test that says it is missing.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('an element or item the test needs is missing')
  return value
}

describe('the bill on paper and on a phone (spec 0103)', () => {
  const page = () => {
    const { container } = render(<BillStatementPage />)
    return Array.from(container.querySelectorAll('*'))
  }

  it('AC-21: printing from a phone gives the same sheet as printing from a desk', async () => {
    const elements = page()
    const root = await stylesOfPage()
    for (const el of elements) {
      // Print's own bar is left off the sheet, whatever its size.
      if (el.closest('.print\\:hidden')) continue
      expect([describeNode(el), meaningful(styleOf(root, el, PHONE_PAPER), el)]).toEqual([
        describeNode(el),
        meaningful(styleOf(root, el, DESK_PAPER), el),
      ])
    }
  })

  it('AC-19: paper gets a table, with its head shown on each sheet and lines that are not cut', async () => {
    page()
    const root = await stylesOfPage()
    for (const paper of [DESK_PAPER, PHONE_PAPER]) {
      const of = (selector: string) => styleOf(root, present(document.querySelector(selector)), paper)
      expect(of('table').display).toBe('table')
      expect(of('thead').display).toBe('table-header-group')
      expect(of('thead').position ?? 'static').toBe('static')
      expect(of('tbody').display).toBe('table-row-group')
      expect(of('tbody tr').display).toBe('table-row')
      expect(of('tbody tr')['break-inside']).toBe('avoid')
    }
  })

  it('AC-19: paper is black on white with thin black lines, no grey and no fills', async () => {
    const elements = page()
    const root = await stylesOfPage()
    const wrong: string[] = []
    let lines = 0
    for (const el of elements) {
      // Left off the sheet altogether.
      if (el.closest('.print\\:hidden')) continue
      const style = styleOf(root, el, DESK_PAPER)
      if (style.color && !/rgb\(0 0 0/.test(style.color)) wrong.push(`${describeNode(el)} color ${style.color}`)
      const fill = style['background-color']
      if (fill && !/rgb\(255 255 255/.test(fill)) wrong.push(`${describeNode(el)} fill ${fill}`)
      if (style.opacity && style.opacity !== '1') wrong.push(`${describeNode(el)} opacity`)
      // A line with no colour of its own takes the app's grey border colour.
      const bordered = Object.entries(style).some(
        ([prop, value]) => /^border(-(top|bottom|left|right))?-width$/.test(prop) && parseFloat(value) > 0,
      )
      if (bordered) {
        lines += 1
        if (!/rgb\(0 0 0/.test(style['border-color'] ?? '')) wrong.push(`${describeNode(el)} grey line`)
      }
    }
    expect(wrong).toEqual([])
    expect(lines).toBeGreaterThan(0)
  })

  it('AC-22: Print is on the screen only', async () => {
    page()
    const root = await stylesOfPage()
    const bar = present(present(document.querySelector('button')).parentElement)
    expect(styleOf(root, bar, PHONE).display).toBe('flex')
    expect(styleOf(root, bar, DESK_PAPER).display).toBe('none')
    expect(styleOf(root, bar, PHONE_PAPER).display).toBe('none')
  })

  it('AC-21: on a phone each line is a block with text of the usual size, not a shrunk table', async () => {
    const elements = page()
    const root = await stylesOfPage()
    expect(styleOf(root, present(document.querySelector('table')), PHONE).display).toBe('block')
    expect(styleOf(root, present(document.querySelector('tbody')), PHONE).display).toBe('block')
    expect(styleOf(root, present(document.querySelector('tbody tr')), PHONE).display).toBe('grid')
    // The column heads are for a screen reader only there.
    expect(styleOf(root, present(document.querySelector('thead')), PHONE).position).toBe('absolute')
    // The reason has the row to itself instead of a narrow column.
    const reason = present(document.querySelectorAll('tbody td')[2])
    expect(styleOf(root, reason, PHONE)['grid-column']).toBe('span 2 / span 2')
    for (const el of elements) {
      const style = styleOf(root, el, PHONE)
      if (style['font-size']) expect(parseFloat(style['font-size'])).toBeGreaterThanOrEqual(0.875)
      expect([style.transform, style.zoom]).toEqual([undefined, undefined])
    }
  })
})
