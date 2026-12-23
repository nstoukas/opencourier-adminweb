// Spec 0105 (AC-10, AC-11, AC-14, AC-17) on the REAL Leaflet map: which moves of the map move the pin, and which never
// do. A faked map would report whatever the test told it to; only Leaflet itself shows what a zoom or a resize fires.
import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { resetCoopAreaForTests } from '../../../components/map/coopArea'
import { createI18n } from '../../../i18n/createI18n'
import type { Language } from '../../../i18n/language'
import { holdAreaBack, resizeMap, stubMapSize } from '../../../test-utils/realLeafletMap'
import PinPicker, { type Point } from './PinPicker'

// The shared stand-in's MapContainer drops `id` and `ref`, which react-leaflet gives to the map's box and to the
// caller, and PinPicker uses both. This one hands them on as react-leaflet does.
jest.mock('react-leaflet', () => {
  const react = jest.requireActual('react')
  const Leaflet = jest.requireActual('leaflet')
  const shared = jest.requireActual('../../../test-utils/realLeafletMap').reactLeafletStandIn
  const Context = react.createContext(null)
  const useMap = () => react.useContext(Context)
  const MapContainer = react.forwardRef(({ children, center, zoom, id, className, ...options }: any, ref: unknown) => {
    const box = react.useRef(null)
    const [map, setMap] = react.useState(null)
    const atMount = react.useRef({ center, zoom, options })
    react.useImperativeHandle(ref, () => map, [map])
    react.useEffect(() => {
      const made = Leaflet.map(box.current, {
        ...atMount.current.options,
        // No animation and no glide after a drag, so a move has ended sooner.
        zoomAnimation: false,
        fadeAnimation: false,
        markerZoomAnimation: false,
        inertia: false,
      })
      made.setView(atMount.current.center, atMount.current.zoom)
      // The shared `realMap()` cannot see this map, so it is kept here.
      ;(globalThis as any).pinTestMap = made
      setMap(made)
      return () => made.remove()
    }, [])
    return react.createElement(
      'div',
      { ref: box, id, className },
      map ? react.createElement(Context.Provider, { value: map }, children) : null,
    )
  })
  const useMapEvents = (handlers: any) => {
    const map = useMap()
    react.useEffect(() => {
      map.on(handlers)
      return () => {
        map.off(handlers)
      }
    }, [map, handlers])
    return map
  }
  return { ...shared, MapContainer, useMap, useMapEvents }
})
jest.mock('protomaps-leaflet', () => jest.requireActual('../../../test-utils/realLeafletMap').protomapsStandIn)

const VOLOS = { latitude: 39.3628, longitude: 22.9435 }
const ATHENS = { latitude: 37.98, longitude: 23.73 }

const originalFetch = global.fetch
let areaArrives: () => Promise<void>
let moves: Point[]

beforeEach(() => {
  resetCoopAreaForTests()
  stubMapSize(590, 288)
  areaArrives = holdAreaBack()
  moves = []
})

afterEach(() => {
  global.fetch = originalFetch
  delete (globalThis as any).pinTestMap
})

type Given = {
  center?: Point
  zoom?: number
  placed?: boolean
  wrong?: boolean
  locked?: boolean
  describedBy?: string
}

const i18n = { en: createI18n('en'), el: createI18n('el') }

function picker(given: Given, language: Language = 'en') {
  return (
    <I18nextProvider i18n={i18n[language]}>
      <PinPicker
        id="restaurant-pin"
        center={given.center ?? VOLOS}
        zoom={given.zoom ?? 16}
        placed={given.placed ?? true}
        wrong={given.wrong ?? false}
        locked={given.locked ?? false}
        describedBy={given.describedBy}
        onMove={(moved) => moves.push(moved)}
      />
    </I18nextProvider>
  )
}

const theMap = (): any => (globalThis as any).pinTestMap
const box = () => theMap().getContainer() as HTMLElement

async function show(given: Given = {}, language: Language = 'en') {
  const view = render(picker(given, language))
  await areaArrives()
  return { ...view, give: (next: Given) => view.rerender(picker(next, language)) }
}

// Leaflet draws a pan over a quarter of a second; this waits for any to end.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 400)))

const ARROW = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 } as const

async function arrow(key: keyof typeof ARROW, on: Element = box(), held: object = {}) {
  fireEvent.keyDown(on, { key, code: key, keyCode: ARROW[key], which: ARROW[key], ...held })
  await settle()
}

async function drag(dx: number, dy: number) {
  const mouse = (x: number, y: number) => ({ clientX: x, clientY: y, button: 0, which: 1 })
  fireEvent.mouseDown(box(), mouse(200, 150))
  fireEvent.mouseMove(box(), mouse(200 + dx / 2, 150 + dy / 2))
  fireEvent.mouseMove(box(), mouse(200 + dx, 150 + dy))
  fireEvent.mouseUp(box(), mouse(200 + dx, 150 + dy))
  await settle()
}

// How far apart two points are on screen, in pixels, at the zoom the map has now.
function pixels(from: Point, to: Point) {
  const at = (point: Point) => theMap().project([point.latitude, point.longitude], theMap().getZoom())
  return { x: at(to).x - at(from).x, y: at(to).y - at(from).y }
}

const atCentre = (point: Point) => {
  expect(theMap().getCenter().lat).toBeCloseTo(point.latitude, 6)
  expect(theMap().getCenter().lng).toBeCloseTo(point.longitude, 6)
}

describe('the admin’s own moves report the point (AC-10)', () => {
  it('AC-10: a drag reports the point now under the pin: the map moved under it', async () => {
    await show()
    box().focus()
    await drag(100, 40)
    expect(moves).toHaveLength(1)
    const [moved] = moves as [Point]
    // The map is dragged right and down, so the point under the pin is west and north by as much.
    expect(pixels(VOLOS, moved).x).toBeCloseTo(-100, -1)
    expect(pixels(VOLOS, moved).y).toBeCloseTo(-40, -1)
    atCentre(moved)
  })

  it.each([
    ['ArrowRight', 20, 0],
    ['ArrowLeft', -20, 0],
    ['ArrowDown', 0, 20],
    ['ArrowUp', 0, -20],
  ] as const)('AC-10: one press of %s moves the point 20 px on screen', async (key, x, y) => {
    await show()
    act(() => box().focus())
    await arrow(key)
    expect(moves).toHaveLength(1)
    expect(Math.round(pixels(VOLOS, moves[0] as Point).x)).toBeCloseTo(x, -0.5)
    expect(Math.round(pixels(VOLOS, moves[0] as Point).y)).toBeCloseTo(y, -0.5)
  })

  it('AC-10: two presses report twice, the second further on', async () => {
    await show({ zoom: 13 })
    act(() => box().focus())
    await arrow('ArrowRight')
    await arrow('ArrowRight')
    expect(moves).toHaveLength(2)
    expect(Math.round(pixels(moves[0] as Point, moves[1] as Point).x)).toBe(20)
  })
})

describe('the map’s own moves never change the point (AC-10)', () => {
  it('AC-10: placing itself, before and after the area arrives', async () => {
    const view = render(picker({}))
    expect(moves).toEqual([])
    await areaArrives()
    await settle()
    expect(theMap().getMaxZoom()).toBe(19)
    expect(moves).toEqual([])
    atCentre(VOLOS)
    view.unmount()
  })

  it.each([
    ['Zoom in', 17],
    ['Zoom out', 15],
  ])('AC-10: the %s button zooms and reports nothing, the pin staying on its point', async (name, zoom) => {
    await show()
    fireEvent.click(screen.getByRole('button', { name }))
    await settle()
    expect(theMap().getZoom()).toBe(zoom)
    atCentre(VOLOS)
    expect(moves).toEqual([])
  })

  it('AC-10: a zoom after a drag reports nothing more', async () => {
    await show()
    await drag(60, 0)
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    await settle()
    expect(moves).toHaveLength(1)
  })

  it.each([
    ['in', -120],
    ['out', 120],
  ])(
    'AC-10: the wheel zooming %s reports nothing and keeps the middle, wherever the pointer is',
    async (_way, deltaY) => {
      await show()
      fireEvent.wheel(box(), { deltaY, clientX: 20, clientY: 20 })
      await waitFor(() => expect(theMap().getZoom()).not.toBe(16))
      await settle()
      atCentre(VOLOS)
      expect(moves).toEqual([])
    },
  )

  it('AC-10: a double click zooms on the middle and reports nothing', async () => {
    await show()
    fireEvent.dblClick(box(), { clientX: 20, clientY: 20 })
    await settle()
    expect(theMap().getZoom()).toBe(17)
    atCentre(VOLOS)
    expect(moves).toEqual([])
  })

  it.each([
    [328, 256],
    [591, 289],
    [801, 257],
  ])('AC-10: a resize to %i x %i reports nothing and leaves the pin on its point', async (width, height) => {
    await show()
    resizeMap(theMap(), width, height)
    await settle()
    atCentre(VOLOS)
    expect(moves).toEqual([])
  })

  it('AC-10: a new point from outside moves the map and goes to zoom 16, without reporting it', async () => {
    const { give } = await show({ zoom: 13, placed: false })
    expect(theMap().getZoom()).toBe(13)
    give({ center: ATHENS, zoom: 16, placed: true })
    await settle()
    atCentre(ATHENS)
    expect(theMap().getZoom()).toBe(16)
    expect(moves).toEqual([])
  })

  it('AC-10: a new point less than a metre away still stands under the pin, at the zoom as it was', async () => {
    const { give } = await show({ zoom: 13 })
    // About half a metre north.
    const near = { ...VOLOS, latitude: VOLOS.latitude + 0.000005 }
    give({ center: near, zoom: 16 })
    await settle()
    atCentre(near)
    expect(theMap().getZoom()).toBe(13)
    expect(moves).toEqual([])
  })

  it('AC-8: a chosen place is zoomed to also when the admin had zoomed out', async () => {
    const { give } = await show()
    act(() => {
      theMap().setZoom(10)
    })
    give({ center: ATHENS })
    await settle()
    atCentre(ATHENS)
    expect(theMap().getZoom()).toBe(16)
    expect(moves).toEqual([])
  })
})

// The page's part of it: what the map reports comes back as the new centre, in six decimals, at the placed zoom.
function Followed({ start }: { start: Point }) {
  const [point, setPoint] = useState<Point | null>(null)
  return (
    <I18nextProvider i18n={i18n.en}>
      <PinPicker
        id="restaurant-pin"
        center={point ?? start}
        zoom={point ? 16 : 13}
        placed={point !== null}
        wrong={false}
        locked={false}
        onMove={(moved) => {
          moves.push(moved)
          setPoint({ latitude: Number(moved.latitude.toFixed(6)), longitude: Number(moved.longitude.toFixed(6)) })
        }}
      />
    </I18nextProvider>
  )
}

describe('a move of the admin’s own keeps their zoom (AC-10)', () => {
  it('AC-10: the first drag, which places the pin, does not jump to another zoom', async () => {
    render(<Followed start={VOLOS} />)
    await areaArrives()
    expect(theMap().getZoom()).toBe(13)
    await drag(80, 0)
    expect(theMap().getZoom()).toBe(13)
    expect(moves).toHaveLength(1)
    atCentre(moves[0] as Point)
  })

  it('AC-10: nor does the first press of an arrow key', async () => {
    render(<Followed start={VOLOS} />)
    await areaArrives()
    act(() => box().focus())
    await arrow('ArrowUp')
    expect(theMap().getZoom()).toBe(13)
    expect(moves).toHaveLength(1)
  })
})

describe('a locked map (AC-5, AC-10)', () => {
  it('does not move by drag or arrows and reports nothing, and moves again once unlocked', async () => {
    const { give } = await show({ locked: true })
    act(() => box().focus())
    await drag(100, 0)
    await arrow('ArrowRight')
    atCentre(VOLOS)
    expect(moves).toEqual([])
    give({ locked: false })
    act(() => {
      box().blur()
      box().focus()
    })
    await arrow('ArrowRight')
    await drag(100, 0)
    expect(moves).toHaveLength(2)
  })

  it('locking a map already on the page stops it too', async () => {
    const { give } = await show()
    act(() => box().focus())
    give({ locked: true })
    await drag(100, 0)
    await arrow('ArrowRight')
    atCentre(VOLOS)
    expect(moves).toEqual([])
  })
})

describe('the zoom buttons (AC-10, AC-17)', () => {
  it.each([
    ['en', 'Zoom in', 'Zoom out'],
    ['el', 'Μεγέθυνση', 'Σμίκρυνση'],
  ] as const)('AC-10: are named in words and are 48 px (%s)', async (language, zoomIn, zoomOut) => {
    await show({}, language)
    for (const name of [zoomIn, zoomOut]) {
      const button = screen.getByRole('button', { name })
      expect(button).toHaveClass('size-12')
      expect(button).toHaveAttribute('type', 'button')
      expect(button).toHaveAttribute('aria-disabled', 'false')
    }
    // Leaflet's own small English ones are not there as well.
    expect(box().querySelector('.leaflet-control-zoom')).toBeNull()
  })

  it.each([
    ['Zoom in', 19, 'Zoom out'],
    ['Zoom out', 0, 'Zoom in'],
  ])(
    'AC-10: %s is off at its end by aria-disabled, keeps the keyboard place and does nothing',
    async (name, end, other) => {
      await show()
      act(() => {
        theMap().setZoom(end)
      })
      const button = screen.getByRole('button', { name })
      expect(button).toHaveAttribute('aria-disabled', 'true')
      expect(button).not.toBeDisabled()
      expect(screen.getByRole('button', { name: other })).toHaveAttribute('aria-disabled', 'false')
      act(() => button.focus())
      fireEvent.click(button)
      await settle()
      expect(theMap().getZoom()).toBe(end)
      expect(document.activeElement).toBe(button)
      expect(moves).toEqual([])
    },
  )
})

describe('the map’s name, messages and keyboard place (AC-10)', () => {
  it.each([
    ['en', 'Map of the pickup point. The arrow keys move it.'],
    ['el', 'Χάρτης του σημείου παραλαβής. Τα βέλη τον μετακινούν.'],
  ] as const)(
    'AC-10: the box Leaflet moves has a name and takes the keyboard place by its id (%s)',
    async (language, name) => {
      await show({}, language)
      const named = screen.getByRole('application', { name })
      expect(named).toBe(box())
      expect(named).toHaveAttribute('id', 'restaurant-pin')
      expect(named).toHaveAttribute('tabindex', '0')
      act(() => document.getElementById('restaurant-pin')?.focus())
      expect(document.activeElement).toBe(box())
    },
  )

  it('AC-10: its messages are tied to it, and follow as they change', async () => {
    const view = render(
      <>
        <p id="one">First line.</p>
        <p id="two">Second line.</p>
        {picker({ describedBy: 'one' })}
      </>,
    )
    await areaArrives()
    expect(box()).toHaveAccessibleDescription('First line.')
    const again = (describedBy?: string) =>
      view.rerender(
        <>
          <p id="one">First line.</p>
          <p id="two">Second line.</p>
          {picker({ describedBy })}
        </>,
      )
    again('one two')
    expect(box()).toHaveAccessibleDescription('First line. Second line.')
    again(undefined)
    expect(box()).not.toHaveAttribute('aria-describedby')
  })
})

describe('how the pin and the frame look (AC-11, AC-14)', () => {
  const pin = (container: HTMLElement) => container.querySelector('svg.pointer-events-none') as SVGElement
  const frame = () => box().parentElement as HTMLElement

  it('AC-11: the pin is drawn pale until it is placed', async () => {
    const { container, give } = await show({ placed: false })
    expect(pin(container)).toHaveClass('opacity-40')
    give({ placed: true })
    expect(pin(container)).not.toHaveClass('opacity-40')
  })

  it('AC-14: a wrong pin gives the map a red frame', async () => {
    const { give } = await show({ wrong: false })
    expect(frame()).not.toHaveClass('border-destructive')
    give({ wrong: true })
    expect(frame()).toHaveClass('border-destructive', 'border-2')
  })

  it('AC-10: the map is not held inside the area: a far pin shows where it is', async () => {
    await show({ center: ATHENS })
    atCentre(ATHENS)
    act(() => {
      theMap().setZoom(6)
    })
    expect(theMap().getZoom()).toBe(6)
  })
})

// An arrow that does not move the map is not a move of the pin, so what comes after it must not count as one.
describe('an arrow key that moves nothing (AC-10, AC-11)', () => {
  it('AC-10: on a zoom button, then zooming with it, the pin is not placed', async () => {
    await show({ placed: false, zoom: 13 })
    act(() => box().focus())
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    act(() => zoomIn.focus())
    await arrow('ArrowDown', zoomIn)
    fireEvent.click(zoomIn)
    await settle()
    expect(theMap().getZoom()).toBe(14)
    expect(moves).toEqual([])
  })

  it.each(['altKey', 'ctrlKey', 'metaKey'])(
    'AC-10: with %s held, which the map leaves to the browser, then a zoom, the pin is not placed',
    async (held) => {
      await show({ placed: false, zoom: 13 })
      act(() => box().focus())
      await arrow('ArrowLeft', box(), { [held]: true })
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
      await settle()
      expect(moves).toEqual([])
    },
  )
})

// What is not a drag or an arrow key must not leave the next move of the map looking like one.
describe('after a locked map, and after the map’s own moves (AC-5, AC-10)', () => {
  it('AC-5: an arrow pressed while locked, then unlocked and zoomed, reports nothing', async () => {
    const { give } = await show({ locked: true })
    act(() => box().focus())
    await arrow('ArrowRight')
    give({ locked: false })
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    await settle()
    expect(theMap().getZoom()).toBe(17)
    atCentre(VOLOS)
    expect(moves).toEqual([])
  })

  it('AC-10: a move of the map’s own that leaves the pin off its point (a pinch) is taken back', async () => {
    await show()
    // About eleven metres north, with no drag and no key.
    act(() => {
      theMap().setView([VOLOS.latitude + 0.0001, VOLOS.longitude], 16, { animate: false })
    })
    await settle()
    atCentre(VOLOS)
    expect(theMap().getZoom()).toBe(16)
    expect(moves).toEqual([])
  })

  it('AC-10: after the admin’s own drag, the point coming back in six decimals does not redraw the map', async () => {
    render(<Followed start={VOLOS} />)
    await areaArrives()
    const redrawn = jest.fn()
    theMap().on('viewprereset', redrawn)
    await drag(83, 37)
    expect(moves).toHaveLength(1)
    expect(redrawn).not.toHaveBeenCalled()
    expect(theMap().getZoom()).toBe(13)
    atCentre(moves[0] as Point)
  })

  it('AC-10: a second arrow press, started before the first point came back, counts too', async () => {
    const { give } = await show()
    act(() => box().focus())
    await arrow('ArrowRight')
    const [first] = moves as [Point]
    // The second press is under way when the page hands the first point back, rounded as the page rounds it.
    fireEvent.keyDown(box(), { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39 })
    give({ center: { latitude: Number(first.latitude.toFixed(6)), longitude: Number(first.longitude.toFixed(6)) } })
    await settle()
    expect(moves).toHaveLength(2)
    expect(Math.round(pixels(first, moves[1] as Point).x)).toBe(20)
    atCentre(moves[1] as Point)
  })
})

// The point the map reported, as the page hands it back.
const handedBack = (point: Point) => ({
  latitude: Number(point.latitude.toFixed(6)),
  longitude: Number(point.longitude.toFixed(6)),
})

describe('the point the map reported, coming back from the page (AC-10)', () => {
  it('AC-10: arriving in the middle of a new drag, it neither snaps the map back nor changes the zoom', async () => {
    const { give } = await show({ zoom: 13, placed: false })
    await drag(80, 0)
    const [first] = moves as [Point]
    // The next drag is under way, the button still down, when the page hands the first point back.
    const mouse = (x: number) => ({ clientX: x, clientY: 150, button: 0, which: 1 })
    fireEvent.mouseDown(box(), mouse(200))
    fireEvent.mouseMove(box(), mouse(230))
    fireEvent.mouseMove(box(), mouse(260))
    const under = theMap().getCenter()
    expect(theMap().distance(under, [first.latitude, first.longitude])).toBeGreaterThan(1)
    give({ center: handedBack(first), zoom: 16, placed: true })
    expect(theMap().getCenter()).toEqual(under)
    expect(theMap().getZoom()).toBe(13)
    fireEvent.mouseUp(box(), mouse(260))
    await settle()
    expect(moves).toHaveLength(2)
    expect(Math.round(pixels(first, moves[1] as Point).x)).toBe(-60)
    atCentre(moves[1] as Point)
  })

  it('AC-8: after another point from the page, the reported one again moves the map there', async () => {
    const { give } = await show()
    await drag(80, 0)
    const first = handedBack(moves[0] as Point)
    give({ center: first })
    give({ center: ATHENS })
    await settle()
    atCentre(ATHENS)
    give({ center: first })
    await settle()
    atCentre(first)
    expect(moves).toHaveLength(1)
  })
})

describe('the zoom buttons after the page moves the map (AC-10)', () => {
  it('AC-10: "Zoom in", off at the closest zoom, works again after a chosen place zooms out', async () => {
    const { give } = await show()
    act(() => {
      theMap().setZoom(19)
    })
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    expect(zoomIn).toHaveAttribute('aria-disabled', 'true')
    give({ center: ATHENS, zoom: 16 })
    await settle()
    expect(theMap().getZoom()).toBe(16)
    expect(zoomIn).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(zoomIn)
    await settle()
    expect(theMap().getZoom()).toBe(17)
  })
})

describe('how far the map may drift from the pin by itself (AC-10)', () => {
  // Moves the map as Leaflet itself would, with no drag and no key. That move draws the whole map once (`reset`), so a
  // second draw is the pin being put back.
  async function drift(x: number, y: number) {
    const redrawn = jest.fn()
    const zoom = theMap().getZoom()
    const at = theMap().project([VOLOS.latitude, VOLOS.longitude], zoom)
    const to = theMap().unproject(at.add([x, y]), zoom)
    theMap().on('viewprereset', redrawn)
    act(() => {
      theMap().setView(to, zoom, { animate: false, reset: true })
    })
    await settle()
    return { to, redrawn }
  }

  it('AC-10: less than a pixel is left alone, without drawing the map again', async () => {
    await show()
    const { to, redrawn } = await drift(0.4, 0.4)
    expect(redrawn).toHaveBeenCalledTimes(1)
    expect(theMap().getCenter()).toEqual(to)
    expect(moves).toEqual([])
  })

  it('AC-10: several pixels are put back exactly', async () => {
    await show()
    const { redrawn } = await drift(5.4, -3.6)
    expect(redrawn).toHaveBeenCalledTimes(2)
    expect(theMap().getCenter()).toEqual({ lat: VOLOS.latitude, lng: VOLOS.longitude })
    expect(moves).toEqual([])
  })
})
