// Spec 0077 (row 271, adminweb half), AC-4: the Instance configuration region map draws the co-op's own map,
// held inside the area, opens on Volos rather than upstream's Princeton, asks for the area's centre only when
// no region is drawn, and explains the edge in a help line under the map.
import React from 'react'
import { act, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../i18n/createI18n'
import { el } from '../i18n/resources/el'
import { en } from '../i18n/resources/en'
import Map from './Map'

// A stand in for Leaflet's map, with what the drawing controls (Geoman) call on it.
const mockMap = {
  pm: { addControls: jest.fn(), removeControls: jest.fn(), setLang: jest.fn() },
  on: jest.fn(),
  off: jest.fn(),
  fitBounds: jest.fn(),
}

// react-leaflet replaced by plain elements showing their props: jsdom cannot draw a Leaflet map.
jest.mock('react-leaflet', () => ({
  MapContainer: ({ children, center, zoom }: any) => (
    <div data-testid="map-container" data-center={JSON.stringify(center)} data-zoom={zoom}>
      {children}
    </div>
  ),
  // Map.tsx hands FeatureGroup a ref, so the stub takes one (forwardRef) without a React warning.
  FeatureGroup: require('react').forwardRef(() => <div data-testid="feature-group" />),
  useMap: () => mockMap,
}))
jest.mock('leaflet/dist/leaflet.css', () => ({}))
jest.mock('@geoman-io/leaflet-geoman-free', () => ({}))
jest.mock('@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css', () => ({}))
jest.mock('protomaps-leaflet', () => ({ leafletLayer: jest.fn() }))
// The layer has its own tests (src/components/map/CoopTileLayer.test.tsx); here a stub shows the props it got.
jest.mock('./map/CoopTileLayer', () => ({
  CoopTileLayer: ({ holdInsideArea, startAtAreaCentre }: { holdInsideArea: boolean; startAtAreaCentre?: boolean }) => (
    <div data-testid="coop-tile-layer" data-hold={String(holdInsideArea)} data-start={String(startAtAreaCentre)} />
  ),
}))

const REGION = [
  {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [22.9, 39.34],
          [23.0, 39.34],
          [23.0, 39.4],
          [22.9, 39.34],
        ],
      ],
    },
    properties: {},
  },
]

const REGION_HELP_EN = 'The map covers the area this instance serves, plus about 10 km. A wider area is a server step.'
const REGION_HELP_EL =
  'Ο χάρτης καλύπτει την περιοχή που εξυπηρετεί αυτή η εγκατάσταση, και περίπου 10 χλμ. γύρω της. Μεγαλύτερη περιοχή είναι ρύθμιση στον διακομιστή.'

describe('Map: the instance region map (spec 0077, AC-4)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('draws the co-op map held inside the area, and no TileLayer', () => {
    render(<Map onUpdate={jest.fn()} />)

    const layers = screen.getAllByTestId('coop-tile-layer')
    expect(layers).toHaveLength(1)
    expect(layers[0]).toHaveAttribute('data-hold', 'true')
  })

  it('with no region drawn: opens on the area centre (startAtAreaCentre true)', () => {
    render(<Map onUpdate={jest.fn()} />)

    expect(screen.getByTestId('coop-tile-layer')).toHaveAttribute('data-start', 'true')
  })

  it('with a region drawn: startAtAreaCentre false, so the region fits the view instead', () => {
    render(<Map onUpdate={jest.fn()} initialGeoJSON={REGION} />)

    expect(screen.getByTestId('coop-tile-layer')).toHaveAttribute('data-start', 'false')
    expect(screen.getByTestId('coop-tile-layer')).toHaveAttribute('data-hold', 'true')
  })

  it('read only with a region: still held inside the area, and no move to the area centre', () => {
    render(<Map onUpdate={jest.fn()} initialGeoJSON={REGION} readOnly />)

    expect(screen.getByTestId('coop-tile-layer')).toHaveAttribute('data-hold', 'true')
    expect(screen.getByTestId('coop-tile-layer')).toHaveAttribute('data-start', 'false')
  })

  it('opens on Volos, not on upstream Princeton', () => {
    render(<Map onUpdate={jest.fn()} />)

    const centre = JSON.parse(screen.getByTestId('map-container').getAttribute('data-center') || '[]')
    expect(centre).toEqual([39.3622, 22.9425])
    expect(centre).not.toEqual([40.344, -74.6514])
  })

  it('shows the help line under the map, in English', () => {
    render(<Map onUpdate={jest.fn()} />)

    const help = screen.getByText(REGION_HELP_EN)
    const map = screen.getByTestId('map-container')
    // Under the map: after it in the page, and not inside it.
    expect(map.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(map.contains(help)).toBe(false)
  })

  it('shows the help line in Greek', () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <Map onUpdate={jest.fn()} initialGeoJSON={REGION} />
      </I18nextProvider>,
    )

    expect(screen.getByText(REGION_HELP_EL)).toBeInTheDocument()
    expect(screen.queryByText(REGION_HELP_EN)).not.toBeInTheDocument()
  })

  it('the help key is components.map.regionHelp, with the spec wording', () => {
    expect(en.components.map.regionHelp).toBe(REGION_HELP_EN)
    expect(el.components.map.regionHelp).toBe(REGION_HELP_EL)
  })
})

// Row 389: the drawing tools speak the reader's language, with the page's own names for five buttons.
describe('Map: the drawing tools in the reader\'s language (row 389)', () => {
  const names = (words: typeof en.components.map.draw) => ({
    buttonTitles: {
      editButton: words.edit,
      dragButton: words.move,
      cutButton: words.cut,
      deleteButton: words.remove,
      rotateButton: words.turn,
    },
  })

  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it.each([
    ['el', el],
    ['en', en],
  ] as const)('%s: sets the language before the controls are added, falling back to it too', (language, words) => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <Map onUpdate={jest.fn()} />
      </I18nextProvider>,
    )

    expect(mockMap.pm.setLang).toHaveBeenLastCalledWith(language, names(words.components.map.draw), language)
    const set = mockMap.pm.setLang.mock.invocationCallOrder[0] ?? Infinity
    const added = mockMap.pm.addControls.mock.invocationCallOrder[0] ?? 0
    expect(set).toBeLessThan(added)
  })

  it('follows a language switch', async () => {
    const i18n = createI18n('en')
    render(
      <I18nextProvider i18n={i18n}>
        <Map onUpdate={jest.fn()} />
      </I18nextProvider>,
    )
    await act(async () => {
      await i18n.changeLanguage('el')
    })

    expect(mockMap.pm.setLang).toHaveBeenLastCalledWith('el', names(el.components.map.draw), 'el')
  })

  it('a read only map has no tools to name', () => {
    render(<Map onUpdate={jest.fn()} initialGeoJSON={REGION} readOnly />)

    expect(mockMap.pm.setLang).not.toHaveBeenCalled()
  })
})
