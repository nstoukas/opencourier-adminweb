// Spec 0077 (row 271, adminweb half): the co-op's own map background, AC-3 to AC-6. Written from the spec's
// acceptance criteria, not from the code: what leafletLayer is given, the limits each kind of map gets (the
// dispatch, SOS and pickup maps are never held inside the area, value 3), the region map's first centre, the single
// read of area.json and what a map shows when that read fails.
import React from 'react'
import '@testing-library/jest-dom'
import { act, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import L from 'leaflet'
import { createI18n } from '../../i18n/createI18n'
import { el } from '../../i18n/resources/el'
import { en } from '../../i18n/resources/en'
import { APP_FONT_FAMILY, CoopTileLayer, appFontInLabelRules } from './CoopTileLayer'
import { TILES_NOT_PREPARED_LOG, resetCoopAreaForTests } from './coopArea'
import { COOP_MAP_ATTRIBUTION } from './mapAttribution'

// protomaps-leaflet ships ES modules that next/jest does not transform, and jsdom has no canvas, so the
// plugin is a mock and the tests read the arguments it was called with.
const mockLeafletLayer = jest.fn()
jest.mock('protomaps-leaflet', () => ({
  leafletLayer: (...args: unknown[]) => mockLeafletLayer(...args),
}))

// A stand in for Leaflet's map: every method the spec names is a jest.fn, so a test can say which were called.
interface FakeMap {
  getContainer: jest.Mock
  attributionControl: { getContainer: jest.Mock }
  getSize: jest.Mock
  getBoundsZoom: jest.Mock
  getZoom: jest.Mock
  setZoom: jest.Mock
  setView: jest.Mock
  setMinZoom: jest.Mock
  setMaxZoom: jest.Mock
  setMaxBounds: jest.Mock
  panInsideBounds: jest.Mock
  whenReady: jest.Mock
  on: jest.Mock
  off: jest.Mock
  fire: jest.Mock
  removeLayer: jest.Mock
  options: { maxBoundsViscosity?: number }
  emit: (event: string) => void
  flushReady: () => void
}

function createFakeMap(opts: { autoReady?: boolean; size?: { x: number; y: number }; zoom?: number } = {}): FakeMap {
  const autoReady = opts.autoReady ?? true
  // A plain style object rather than a jsdom element: jsdom's CSS parser drops `hsl(var(--muted))`, which a
  // real browser keeps.
  const container = { style: { backgroundColor: '' } }
  const attributionElement = document.createElement('div')
  const listeners = new Map<string, Set<() => void>>()
  const ready: Array<() => void> = []
  const fake: FakeMap = {
    getContainer: jest.fn(() => container),
    attributionControl: { getContainer: jest.fn(() => attributionElement) },
    getSize: jest.fn(() => opts.size ?? { x: 400, y: 300 }),
    getBoundsZoom: jest.fn(() => 11),
    getZoom: jest.fn(() => opts.zoom ?? 15),
    setZoom: jest.fn(),
    setView: jest.fn(),
    setMinZoom: jest.fn(),
    setMaxZoom: jest.fn(),
    setMaxBounds: jest.fn(),
    panInsideBounds: jest.fn(),
    whenReady: jest.fn((callback: () => void) => {
      if (autoReady) callback()
      else ready.push(callback)
    }),
    on: jest.fn((event: string, handler: () => void) => {
      const set = listeners.get(event) ?? new Set<() => void>()
      set.add(handler)
      listeners.set(event, set)
    }),
    off: jest.fn((event: string, handler: () => void) => {
      listeners.get(event)?.delete(handler)
    }),
    fire: jest.fn((event: string) => {
      listeners.get(event)?.forEach((handler) => handler())
    }),
    removeLayer: jest.fn(),
    options: {},
    emit: (event: string) => listeners.get(event)?.forEach((handler) => handler()),
    flushReady: () => {
      while (ready.length > 0) ready.shift()?.()
    },
  }
  return fake
}

// Two maps on one page each get their own fake map through this context.
const MockMapContext = React.createContext<FakeMap | null>(null)
let mockCurrentMap: FakeMap = createFakeMap()

jest.mock('react-leaflet', () => ({
  useMap: () => {
    const fromContext = React.useContext(MockMapContext)
    return fromContext ?? mockCurrentMap
  },
}))

// area.json as tiles/refresh.sh writes it (extra fields included).
const AREA_JSON = {
  bounds: [22.78, 39.23, 23.12, 39.51],
  maxZoom: 15,
  builtAt: '2026-12-13T02:00:00Z',
  build: '20261212',
}
const AREA_BOUNDS = L.latLngBounds([39.23, 22.78], [39.51, 23.12])

function makeFakeLayer(labelRules: unknown[] = []) {
  return { labelRules, addTo: jest.fn() }
}

function answer(status: number, body: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: jest.fn().mockResolvedValue(body) } as unknown as Response
}

function setNodeEnv(value: string | undefined) {
  Object.defineProperty(process.env, 'NODE_ENV', { value, writable: true, configurable: true })
}

describe('CoopTileLayer (spec 0077, AC-3 to AC-6)', () => {
  const originalFetch = global.fetch
  const originalEnv = process.env.NODE_ENV

  beforeEach(() => {
    // Each test is a fresh page load: no shared read of area.json left over.
    resetCoopAreaForTests()
    mockLeafletLayer.mockReset()
    mockLeafletLayer.mockImplementation(() => makeFakeLayer())
    mockCurrentMap = createFakeMap()
  })

  afterEach(() => {
    global.fetch = originalFetch
    setNodeEnv(originalEnv)
    jest.restoreAllMocks()
  })

  describe('AC-3: the layer', () => {
    it('calls leafletLayer with the own-origin file, light, el, the data zoom from area.json, 19 and the credit, adds it, and removes it on unmount', async () => {
      const layer = makeFakeLayer()
      mockLeafletLayer.mockReturnValue(layer)
      global.fetch = jest.fn().mockResolvedValue(answer(200, { ...AREA_JSON, maxZoom: 14 }))

      const { unmount } = render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => expect(mockLeafletLayer).toHaveBeenCalledTimes(1))
      expect(mockLeafletLayer).toHaveBeenCalledWith({
        url: '/tiles/area.pmtiles',
        flavor: 'light',
        lang: 'el',
        // area.json's maxZoom, not a constant.
        maxDataZoom: 14,
        maxZoom: 19,
        attribution: COOP_MAP_ATTRIBUTION,
      })
      expect(layer.addTo).toHaveBeenCalledWith(mockCurrentMap)
      expect(mockCurrentMap.removeLayer).not.toHaveBeenCalled()
      // The credit shows while a layer is on the map, and no note does.
      expect(mockCurrentMap.attributionControl.getContainer().style.display).toBe('')
      expect(screen.queryByRole('status')).not.toBeInTheDocument()

      unmount()
      expect(mockCurrentMap.removeLayer).toHaveBeenCalledWith(layer)
    })

    it('swaps the app font into the layer label rules before the layer is drawn', async () => {
      const labelRules = [{ symbolizer: { font: '400 12px sans-serif' } }]
      mockLeafletLayer.mockReturnValue(makeFakeLayer(labelRules))
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea={false} />)

      await waitFor(() => expect(mockLeafletLayer).toHaveBeenCalledTimes(1))
      expect(labelRules[0]?.symbolizer.font).toBe(`400 12px ${APP_FONT_FAMILY}`)
    })

    it('adds no layer when the map unmounts before area.json answers', async () => {
      let resolveFetch: (response: Response) => void = () => undefined
      global.fetch = jest.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve
          }),
      )

      const { unmount } = render(<CoopTileLayer holdInsideArea />)
      unmount()
      await act(async () => {
        resolveFetch(answer(200, AREA_JSON))
        // Let the read's promise chain settle inside act.
        await Promise.resolve()
      })

      expect(mockLeafletLayer).not.toHaveBeenCalled()
    })
  })

  describe('AC-3: labels in the app font (appFontInLabelRules)', () => {
    it('a font string ending in sans-serif gets the app stack; any other font is left alone', () => {
      const rules = [{ symbolizer: { font: '400 12px sans-serif' } }, { symbolizer: { font: '600 14px serif' } }]

      appFontInLabelRules(rules)

      expect(rules[0]?.symbolizer.font).toBe(`400 12px ${APP_FONT_FAMILY}`)
      expect(rules[1]?.symbolizer.font).toBe('600 14px serif')
    })

    it('a font function is wrapped so what it returns gets the app stack, with its arguments passed on', () => {
      const pick = jest.fn((zoom: number, big: boolean) => (big ? `700 ${zoom}px sans-serif` : '400 11px serif'))
      const rules: Array<{ symbolizer: { font: (...args: unknown[]) => unknown } }> = [
        { symbolizer: { font: pick as (...args: unknown[]) => unknown } },
      ]

      appFontInLabelRules(rules)

      expect(rules[0]?.symbolizer.font(14, true)).toBe(`700 14px ${APP_FONT_FAMILY}`)
      expect(pick).toHaveBeenCalledWith(14, true)
      expect(rules[0]?.symbolizer.font(10, false)).toBe('400 11px serif')
    })

    it('a family of sans-serif becomes the app stack; another family is left alone', () => {
      const rules = [{ symbolizer: { family: 'sans-serif' } }, { symbolizer: { family: 'serif' } }]

      appFontInLabelRules(rules)

      expect(rules[0]?.symbolizer.family).toBe(APP_FONT_FAMILY)
      expect(rules[1]?.symbolizer.family).toBe('serif')
    })

    it('the app stack names no web font that would have to be downloaded', () => {
      expect(APP_FONT_FAMILY).toMatch(/sans-serif$/)
      expect(APP_FONT_FAMILY).not.toMatch(/url\(|https?:/)
    })
  })

  describe('AC-4: the limits', () => {
    it('held inside the area: inside whenReady, min zoom from getBoundsZoom(bounds, true), max zoom 19, viscosity 1, setMaxBounds(bounds)', async () => {
      mockCurrentMap = createFakeMap({ autoReady: false, zoom: 15 })
      mockCurrentMap.getBoundsZoom.mockReturnValue(11)
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => expect(mockCurrentMap.whenReady).toHaveBeenCalled())
      // Nothing before Leaflet says the map is ready.
      expect(mockCurrentMap.setMinZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.setMaxBounds).not.toHaveBeenCalled()

      act(() => mockCurrentMap.flushReady())

      expect(mockCurrentMap.getBoundsZoom).toHaveBeenCalledWith(AREA_BOUNDS, true)
      expect(mockCurrentMap.setMinZoom).toHaveBeenCalledWith(11)
      expect(mockCurrentMap.setMaxZoom).toHaveBeenCalledWith(19)
      expect(mockCurrentMap.options.maxBoundsViscosity).toBe(1)
      expect(mockCurrentMap.setMaxBounds).toHaveBeenCalledWith(AREA_BOUNDS)
      // Zoom 15 is already above the least zoom 11: the view is left alone.
      expect(mockCurrentMap.setZoom).not.toHaveBeenCalled()
    })

    it('value 3: not held inside the area (dispatch, SOS, pickup) sets only the max zoom: no min zoom, no zoom change, no max bounds, no pan, on ready or on resize', async () => {
      // Zoom 9 is wider than the area (11): a held map would be zoomed in.
      mockCurrentMap = createFakeMap({ zoom: 9 })
      mockCurrentMap.getBoundsZoom.mockReturnValue(11)
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea={false} />)

      await waitFor(() => expect(mockCurrentMap.setMaxZoom).toHaveBeenCalledWith(19))

      mockCurrentMap.getBoundsZoom.mockReturnValue(12)
      act(() => mockCurrentMap.emit('resize'))
      expect(mockCurrentMap.setMaxZoom).toHaveBeenCalledTimes(2)

      expect(mockCurrentMap.setMinZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.options).not.toHaveProperty('minZoom')
      expect(mockCurrentMap.setZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.setView).not.toHaveBeenCalled()
      expect(mockCurrentMap.setMaxBounds).not.toHaveBeenCalled()
      expect(mockCurrentMap.panInsideBounds).not.toHaveBeenCalled()
      expect(mockCurrentMap.options.maxBoundsViscosity).toBeUndefined()
    })

    it('recomputes the least zoom on resize, and only then raises the zoom, without animation, when below it', async () => {
      mockCurrentMap = createFakeMap({ zoom: 12 })
      mockCurrentMap.getBoundsZoom.mockReturnValue(11)
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => expect(mockCurrentMap.setMinZoom).toHaveBeenCalledWith(11))
      expect(mockCurrentMap.setZoom).not.toHaveBeenCalled()

      // The map grows: the area now fills it only at zoom 13, above the current 12.
      mockCurrentMap.getBoundsZoom.mockReturnValue(13)
      act(() => mockCurrentMap.emit('resize'))

      expect(mockCurrentMap.getBoundsZoom).toHaveBeenLastCalledWith(AREA_BOUNDS, true)
      expect(mockCurrentMap.setMinZoom).toHaveBeenLastCalledWith(13)
      expect(mockCurrentMap.setMaxZoom).toHaveBeenLastCalledWith(19)
      expect(mockCurrentMap.setZoom).toHaveBeenCalledTimes(1)
      expect(mockCurrentMap.setZoom).toHaveBeenCalledWith(13, { animate: false })
    })

    it('held: raises a zoom below the least zoom on ready, never animated', async () => {
      mockCurrentMap = createFakeMap({ zoom: 9 })
      mockCurrentMap.getBoundsZoom.mockReturnValue(12)
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => expect(mockCurrentMap.setMinZoom).toHaveBeenCalledWith(12))
      expect(mockCurrentMap.setZoom).toHaveBeenCalledWith(12, { animate: false })
    })

    it('does nothing while the map has no size (a closed dialog), and applies the limits on the first resize with a size', async () => {
      mockCurrentMap = createFakeMap({ size: { x: 0, y: 0 }, zoom: 8 })
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => expect(mockLeafletLayer).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(mockCurrentMap.whenReady).toHaveBeenCalled())
      expect(mockCurrentMap.setMinZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.setMaxZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.setZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.setMaxBounds).not.toHaveBeenCalled()

      // Still zero after a resize: still nothing.
      act(() => mockCurrentMap.emit('resize'))
      expect(mockCurrentMap.setMinZoom).not.toHaveBeenCalled()

      mockCurrentMap.getSize.mockReturnValue({ x: 500, y: 400 })
      mockCurrentMap.getBoundsZoom.mockReturnValue(11)
      act(() => mockCurrentMap.emit('resize'))

      expect(mockCurrentMap.setMinZoom).toHaveBeenCalledWith(11)
      expect(mockCurrentMap.setMaxZoom).toHaveBeenCalledWith(19)
      expect(mockCurrentMap.setMaxBounds).toHaveBeenCalledWith(AREA_BOUNDS)
    })

    it('stops listening to resize when it unmounts', async () => {
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      const { unmount } = render(<CoopTileLayer holdInsideArea />)
      await waitFor(() => expect(mockCurrentMap.setMinZoom).toHaveBeenCalledTimes(1))

      unmount()
      act(() => mockCurrentMap.emit('resize'))

      expect(mockCurrentMap.setMinZoom).toHaveBeenCalledTimes(1)
    })

    it('reads /tiles/area.json once per page with two maps mounted, and both maps get the layer', async () => {
      const fetchMock = jest.fn().mockResolvedValue(answer(200, AREA_JSON))
      global.fetch = fetchMock
      const first = createFakeMap()
      const second = createFakeMap()

      render(
        <>
          <MockMapContext.Provider value={first}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
          <MockMapContext.Provider value={second}>
            <CoopTileLayer holdInsideArea={false} />
          </MockMapContext.Provider>
        </>,
      )

      await waitFor(() => expect(mockLeafletLayer).toHaveBeenCalledTimes(2))
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledWith('/tiles/area.json')
      // Each map got its own limits: held for the first, not for the second.
      expect(first.setMaxBounds).toHaveBeenCalledWith(AREA_BOUNDS)
      expect(second.setMaxBounds).not.toHaveBeenCalled()
    })

    it('a map mounted later on the same page reuses the read instead of fetching again', async () => {
      const fetchMock = jest.fn().mockResolvedValue(answer(200, AREA_JSON))
      global.fetch = fetchMock
      const first = createFakeMap()
      const second = createFakeMap()

      const { rerender } = render(
        <MockMapContext.Provider value={first}>
          <CoopTileLayer holdInsideArea />
        </MockMapContext.Provider>,
      )
      await waitFor(() => expect(mockLeafletLayer).toHaveBeenCalledTimes(1))

      rerender(
        <>
          <MockMapContext.Provider value={first}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
          <MockMapContext.Provider value={second}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
        </>,
      )
      await waitFor(() => expect(mockLeafletLayer).toHaveBeenCalledTimes(2))

      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
  })

  describe('AC-4: the region map opens on the area centre when no region is drawn (startAtAreaCentre)', () => {
    it('true: once the area arrives the view is set, without animation, on the centre of area.json bounds, before the limits', async () => {
      mockCurrentMap = createFakeMap({ zoom: 14 })
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea startAtAreaCentre />)

      await waitFor(() => expect(mockCurrentMap.setView).toHaveBeenCalledTimes(1))
      const [centre, zoom, options] = mockCurrentMap.setView.mock.calls[0] as [L.LatLng, number, { animate: boolean }]
      // The centre of [22.78, 39.23, 23.12, 39.51].
      expect(centre.lat).toBeCloseTo(39.37, 6)
      expect(centre.lng).toBeCloseTo(22.95, 6)
      expect(zoom).toBe(14)
      expect(options).toEqual({ animate: false })
      // Before the limits are applied.
      const setViewOrder = mockCurrentMap.setView.mock.invocationCallOrder[0] ?? Infinity
      const minZoomOrder = mockCurrentMap.setMinZoom.mock.invocationCallOrder[0] ?? -Infinity
      const maxBoundsOrder = mockCurrentMap.setMaxBounds.mock.invocationCallOrder[0] ?? -Infinity
      expect(setViewOrder).toBeLessThan(minZoomOrder)
      expect(setViewOrder).toBeLessThan(maxBoundsOrder)
    })

    it('false (a region is drawn): no setView to the area centre', async () => {
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea startAtAreaCentre={false} />)

      await waitFor(() => expect(mockCurrentMap.setMinZoom).toHaveBeenCalled())
      expect(mockCurrentMap.setView).not.toHaveBeenCalled()
    })

    it('left out: no setView (only the region map asks for it)', async () => {
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => expect(mockCurrentMap.setMinZoom).toHaveBeenCalled())
      expect(mockCurrentMap.setView).not.toHaveBeenCalled()
    })

    it('a region that loads before the area turns it off: no setView when the area then arrives', async () => {
      let resolveFetch: (response: Response) => void = () => undefined
      global.fetch = jest.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve
          }),
      )

      const { rerender } = render(<CoopTileLayer holdInsideArea startAtAreaCentre />)
      rerender(<CoopTileLayer holdInsideArea startAtAreaCentre={false} />)
      await act(async () => {
        resolveFetch(answer(200, AREA_JSON))
        // Let the read's promise chain settle inside act.
        await Promise.resolve()
      })

      await waitFor(() => expect(mockCurrentMap.setMinZoom).toHaveBeenCalled())
      expect(mockCurrentMap.setView).not.toHaveBeenCalled()
    })

    it('a region drawn after the area arrived does not rebuild the layer or move the view again', async () => {
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA_JSON))

      const { rerender } = render(<CoopTileLayer holdInsideArea startAtAreaCentre />)
      await waitFor(() => expect(mockCurrentMap.setView).toHaveBeenCalledTimes(1))

      rerender(<CoopTileLayer holdInsideArea startAtAreaCentre={false} />)

      expect(mockLeafletLayer).toHaveBeenCalledTimes(1)
      expect(mockCurrentMap.removeLayer).not.toHaveBeenCalled()
      expect(mockCurrentMap.setView).toHaveBeenCalledTimes(1)
    })
  })

  describe('AC-5: the plain background and the note', () => {
    it('while area.json is loading: the muted background, no note, the children render, no layer, the credit hidden', () => {
      global.fetch = jest.fn(() => new Promise<Response>(() => undefined))
      const container = mockCurrentMap.getContainer()
      container.style.backgroundColor = 'rgb(221, 221, 221)'

      const { unmount } = render(
        <div>
          <CoopTileLayer holdInsideArea />
          <div data-testid="marker">a rider</div>
        </div>,
      )

      expect(container.style.backgroundColor).toBe('hsl(var(--muted))')
      expect(screen.getByTestId('marker')).toBeInTheDocument()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(screen.queryByText('Map background unavailable')).not.toBeInTheDocument()
      expect(mockLeafletLayer).not.toHaveBeenCalled()
      expect(mockCurrentMap.attributionControl.getContainer().style.display).toBe('none')

      unmount()
      expect(container.style.backgroundColor).toBe('rgb(221, 221, 221)')
    })

    it.each([
      ['a 404', () => Promise.resolve(answer(404, null))],
      ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
      ['a 500 whose body is valid area JSON (only a 200 counts)', () => Promise.resolve(answer(500, AREA_JSON))],
      ['a 200 that is not JSON', () => Promise.resolve({ status: 200, ok: true, json: jest.fn().mockRejectedValue(new SyntaxError('bad')) } as unknown as Response)],
      ['JSON with no bounds', () => Promise.resolve(answer(200, { maxZoom: 15 }))],
      ['bounds of three numbers', () => Promise.resolve(answer(200, { bounds: [22.78, 39.23, 23.12], maxZoom: 15 }))],
      ['west >= east', () => Promise.resolve(answer(200, { bounds: [23.12, 39.23, 22.78, 39.51], maxZoom: 15 }))],
      ['a non integer maxZoom', () => Promise.resolve(answer(200, { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: 14.5 }))],
    ])('on %s: the note with role="status", no layer, no limits, the credit hidden, the muted background and the children', async (_label, fetchImpl) => {
      const fetchMock = jest.fn(fetchImpl)
      global.fetch = fetchMock as unknown as typeof fetch

      render(
        <div>
          <CoopTileLayer holdInsideArea />
          <div data-testid="marker">a pin</div>
        </div>,
      )

      const note = await screen.findByRole('status')
      expect(note).toHaveTextContent('Map background unavailable')
      expect(screen.getByTestId('marker')).toBeInTheDocument()
      expect(mockLeafletLayer).not.toHaveBeenCalled()
      expect(mockCurrentMap.setMinZoom).not.toHaveBeenCalled()
      expect(mockCurrentMap.setMaxBounds).not.toHaveBeenCalled()
      expect(mockCurrentMap.attributionControl.getContainer().style.display).toBe('none')
      expect(mockCurrentMap.getContainer().style.backgroundColor).toBe('hsl(var(--muted))')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('a map whose attribution control is turned off still shows the note without an error', async () => {
      const withoutControl = createFakeMap() as unknown as Record<string, unknown>
      delete withoutControl.attributionControl
      mockCurrentMap = withoutControl as unknown as FakeMap
      global.fetch = jest.fn().mockResolvedValue(answer(404, null))

      render(<CoopTileLayer holdInsideArea />)

      expect(await screen.findByRole('status')).toHaveTextContent('Map background unavailable')
    })

    it('in development: one console.warn naming ./devup.sh tiles-data, and no retry when a second map mounts', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const fetchMock = jest.fn().mockResolvedValue(answer(404, null))
      global.fetch = fetchMock
      setNodeEnv('development')
      const first = createFakeMap()
      const second = createFakeMap()

      const { rerender } = render(
        <MockMapContext.Provider value={first}>
          <CoopTileLayer holdInsideArea={false} />
        </MockMapContext.Provider>,
      )
      await screen.findByRole('status')

      rerender(
        <>
          <MockMapContext.Provider value={first}>
            <CoopTileLayer holdInsideArea={false} />
          </MockMapContext.Provider>
          <MockMapContext.Provider value={second}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
        </>,
      )
      await waitFor(() => expect(screen.getAllByRole('status')).toHaveLength(2))

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith('Map tiles not prepared: ./devup.sh tiles-data')
      expect(TILES_NOT_PREPARED_LOG).toBe('Map tiles not prepared: ./devup.sh tiles-data')
    })

    it('the note names no command: the dev line is a console line only, never on the map', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      setNodeEnv('development')
      global.fetch = jest.fn().mockResolvedValue(answer(404, null))

      render(<CoopTileLayer holdInsideArea />)

      const note = await screen.findByRole('status')
      expect(note.textContent).not.toMatch(/devup|tiles-data/)
    })

    it('the note key is components.map.backgroundUnavailable, with the spec wording in English and Greek', async () => {
      expect(en.components.map.backgroundUnavailable).toBe('Map background unavailable')
      expect(el.components.map.backgroundUnavailable).toBe('Ο χάρτης δεν είναι διαθέσιμος')
      global.fetch = jest.fn().mockResolvedValue(answer(404, null))

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <CoopTileLayer holdInsideArea />
        </I18nextProvider>,
      )

      expect(await screen.findByRole('status')).toHaveTextContent('Ο χάρτης δεν είναι διαθέσιμος')
    })
  })
})
