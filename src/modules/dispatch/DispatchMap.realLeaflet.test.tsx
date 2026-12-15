// Spec 0077, AC-4 and value 3, on the REAL Leaflet map: the dispatcher can frame a rider who is outside the area,
// by panning there and by zooming out past it.
import React from 'react'
import { act, render } from '@testing-library/react'
import type { DispatchMapDto } from '@/backend-admin-sdk'
import { resetCoopAreaForTests } from '../../components/map/coopArea'
import { holdAreaBack, realMap, stubMapSize } from '../../test-utils/realLeafletMap'
import DispatchMap from './DispatchMap'

jest.mock('react-leaflet', () => jest.requireActual('../../test-utils/realLeafletMap').reactLeafletStandIn)
jest.mock('protomaps-leaflet', () => jest.requireActual('../../test-utils/realLeafletMap').protomapsStandIn)

const FAR_RIDER: [number, number] = [40.64, 22.94]
const ANSWER: DispatchMapDto = {
  couriers: [
    { id: 'c-far', name: 'Far Rider', latitude: FAR_RIDER[0], longitude: FAR_RIDER[1], state: 'BUSY', carrying: [] },
  ],
  waitingDeliveries: [],
}
// The dev instance's service area.
const REGION = {
  type: 'Polygon',
  coordinates: [
    [
      [22.88, 39.33],
      [23.02, 39.33],
      [23.02, 39.41],
      [22.88, 39.41],
      [22.88, 39.33],
    ],
  ],
}

describe('DispatchMap on a real Leaflet map (spec 0077, AC-4)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    resetCoopAreaForTests()
    stubMapSize(590, 418)
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('the area arriving leaves the fitted view alone, and a rider far outside can be brought on screen', async () => {
    const areaArrives = holdAreaBack()
    render(<DispatchMap map={ANSWER} region={REGION} />)
    const map = realMap()
    const fitted = { zoom: map.getZoom(), centre: map.getCenter() }

    await areaArrives()

    expect(map.getMaxZoom()).toBe(19)
    expect(map.getZoom()).toBe(fitted.zoom)
    expect(map.getCenter().equals(fitted.centre)).toBe(true)

    // Zooming out alone reaches the rider: no least zoom stops it.
    expect(map.getBounds().contains(FAR_RIDER)).toBe(false)
    act(() => {
      map.setZoom(6)
    })
    expect(map.getZoom()).toBe(6)
    expect(map.getBounds().contains(FAR_RIDER)).toBe(true)

    // And so does panning: nothing pulls the map back to the area.
    act(() => {
      map.setView(FAR_RIDER, 15)
    })
    expect(map.getCenter().lat).toBeCloseTo(FAR_RIDER[0], 6)
    expect(map.getZoom()).toBe(15)
  })
})
