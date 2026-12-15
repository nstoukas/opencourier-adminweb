// Spec 0077, AC-4 and spec 0024, AC-4, on the REAL Leaflet map: a pickup pin placed outside the area is exactly
// the mistake this map is here to show, so the area's limits must not pull the view away from it.
import React from 'react'
import { act, render } from '@testing-library/react'
import { resetCoopAreaForTests } from '../../../components/map/coopArea'
import { holdAreaBack, realMap, stubMapSize } from '../../../test-utils/realLeafletMap'
import PickupPinMap from './PickupPinMap'

jest.mock('react-leaflet', () => jest.requireActual('../../../test-utils/realLeafletMap').reactLeafletStandIn)
jest.mock('protomaps-leaflet', () => jest.requireActual('../../../test-utils/realLeafletMap').protomapsStandIn)

describe('PickupPinMap on a real Leaflet map (spec 0077, AC-4)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    resetCoopAreaForTests()
    stubMapSize(590, 190)
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it.each([
    ['in Athens, far outside the area', 37.98, 23.73],
    ['in Volos', 39.3628, 22.9435],
  ])('a pin %s stays at the middle of the map when the area arrives, and the map can zoom out past the area', async (_label, latitude, longitude) => {
    const areaArrives = holdAreaBack()
    render(<PickupPinMap latitude={latitude} longitude={longitude} />)
    const map = realMap()

    await areaArrives()

    // The area has arrived: its most zoom is set.
    expect(map.getMaxZoom()).toBe(19)
    expect(map.getZoom()).toBe(16)
    expect(map.getBounds().contains([latitude, longitude])).toBe(true)
    expect(map.getCenter().lat).toBeCloseTo(latitude, 6)
    expect(map.getCenter().lng).toBeCloseTo(longitude, 6)
    act(() => {
      map.setZoom(6)
    })
    expect(map.getZoom()).toBe(6)
    expect(map.getBounds().contains([latitude, longitude])).toBe(true)
  })
})
