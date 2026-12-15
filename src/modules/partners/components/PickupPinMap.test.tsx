import React from 'react'
import { render, screen } from '@testing-library/react'
import PickupPinMap from './PickupPinMap'

// react-leaflet replaced by plain elements that show the props they were given, as
// SosTrailMap.test.tsx does: JSDOM cannot draw a Leaflet map.
jest.mock('react-leaflet', () => ({
  MapContainer: ({ children, center, zoom, scrollWheelZoom, dragging }: any) => (
    <div
      data-testid="map-container"
      data-center={JSON.stringify(center)}
      data-zoom={zoom}
      data-scroll-wheel-zoom={String(scrollWheelZoom)}
      data-dragging={String(dragging)}
    >
      {children}
    </div>
  ),
  CircleMarker: ({ center }: any) => <div data-testid="circle-marker" data-center={JSON.stringify(center)} />,
  Marker: () => <div data-testid="marker" />,
}))

jest.mock('leaflet/dist/leaflet.css', () => ({}))
// The co-op's map layer has its own tests; here it is a stub (the plugin's dependencies are ES modules that
// next/jest does not transform). `data-hold` says whether the map is held inside the area.
jest.mock('protomaps-leaflet', () => ({ leafletLayer: jest.fn() }))
jest.mock('../../../components/map/CoopTileLayer', () => ({
  ...jest.requireActual('../../../components/map/CoopTileLayer'),
  CoopTileLayer: ({ holdInsideArea }: { holdInsideArea: boolean }) => (
    <div data-testid="coop-tile-layer" data-hold={String(holdInsideArea)} />
  ),
}))

describe('PickupPinMap (spec 0024, AC-4)', () => {
  it('draws one CircleMarker at the pickup point, centred there at zoom 16', () => {
    render(<PickupPinMap latitude={39.3628} longitude={22.9435} />)

    expect(screen.getAllByTestId('circle-marker')).toHaveLength(1)
    const marker = screen.getByTestId('circle-marker')
    expect(JSON.parse(marker.getAttribute('data-center') || '[]')).toEqual([39.3628, 22.9435])
    expect(screen.queryByTestId('marker')).toBeNull()

    const map = screen.getByTestId('map-container')
    expect(JSON.parse(map.getAttribute('data-center') || '[]')).toEqual([39.3628, 22.9435])
    expect(map).toHaveAttribute('data-zoom', '16')
  })

  // Not held: a pin outside the area is the mistake this map is here to show (spec 0077, row 271's review).
  it('draws the co-op map not held inside the area, and no TileLayer (spec 0077, AC-4, AC-7)', () => {
    render(<PickupPinMap latitude={39.3628} longitude={22.9435} />)

    const layers = screen.getAllByTestId('coop-tile-layer')
    expect(layers).toHaveLength(1)
    expect(layers[0]).toHaveAttribute('data-hold', 'false')
  })

  it('is read only: no scroll wheel zoom and no dragging, at a fixed height', () => {
    render(<PickupPinMap latitude={39.3628} longitude={22.9435} />)

    const map = screen.getByTestId('map-container')
    expect(map).toHaveAttribute('data-scroll-wheel-zoom', 'false')
    expect(map).toHaveAttribute('data-dragging', 'false')
    expect(screen.getByTestId('pickup-pin-map')).toHaveClass('h-48')
  })
})
