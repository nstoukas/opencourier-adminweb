// Spec 0077, AC-4 and value 3, on the REAL Leaflet map: a rider in trouble is on the dispatcher's screen however
// far their trail runs past the co-op's own map. A fake map cannot show this: Leaflet itself clamps a fit to the
// least zoom, which once left the rider's newest point off screen.
import React from 'react'
import { act, render } from '@testing-library/react'
import type L from 'leaflet'
import type { SosPointAdminDto } from '@/backend-admin-sdk'
import { resetCoopAreaForTests } from '../../components/map/coopArea'
import { holdAreaBack, realMap, resizeMap, stubMapSize } from '../../test-utils/realLeafletMap'
import SosTrailMap from './SosTrailMap'

jest.mock('react-leaflet', () => jest.requireActual('../../test-utils/realLeafletMap').reactLeafletStandIn)
jest.mock('protomaps-leaflet', () => jest.requireActual('../../test-utils/realLeafletMap').protomapsStandIn)

// 25 km north from the port, past the area's north edge (39.494). Oldest first, as the backend sends them.
const TRAIL: SosPointAdminDto[] = [39.36, 39.42, 39.5, 39.585].map((latitude, minute) => ({
  latitude,
  longitude: 22.95,
  accuracyMetres: 5,
  recordedAt: `2026-11-03T10:0${minute}:00Z`,
}))
const OLDEST: [number, number] = [39.36, 22.95]
const NEWEST: [number, number] = [39.585, 22.95]

describe('SosTrailMap on a real Leaflet map: a trail longer than the area (spec 0077, AC-4)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    resetCoopAreaForTests()
    stubMapSize(590, 418)
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  function expectWholeTrailAndFreeZoom(map: L.Map) {
    // The area has arrived (its most zoom is set), so the limits had their chance.
    expect(map.getMaxZoom()).toBe(19)
    expect(map.getBounds().contains(NEWEST)).toBe(true)
    expect(map.getBounds().contains(OLDEST)).toBe(true)
    // The dispatcher can still look wider than the area (which fills this map at zoom 12).
    act(() => {
      map.setZoom(8)
    })
    expect(map.getZoom()).toBe(8)
  }

  it('the area arrives AFTER the map fitted the trail: the view stays, with the newest point on it', async () => {
    const areaArrives = holdAreaBack()
    render(<SosTrailMap points={TRAIL} />)
    const map = realMap()
    const fitted = { zoom: map.getZoom(), centre: map.getCenter() }
    expect(map.getBounds().contains(NEWEST)).toBe(true)

    await areaArrives()

    expect(map.getZoom()).toBe(fitted.zoom)
    expect(map.getCenter().equals(fitted.centre)).toBe(true)
    expectWholeTrailAndFreeZoom(map)
  })

  it('the area arrives BEFORE the trail: the fit still takes in the whole trail', async () => {
    const areaArrives = holdAreaBack()
    const { rerender } = render(<SosTrailMap points={[]} />)
    await areaArrives()
    const map = realMap()
    expect(map.getMaxZoom()).toBe(19)

    rerender(<SosTrailMap points={TRAIL} />)

    expectWholeTrailAndFreeZoom(map)
  })

  it('a resize of the window does not zoom the trail in or push the newest point off', async () => {
    const areaArrives = holdAreaBack()
    render(<SosTrailMap points={TRAIL} />)
    await areaArrives()
    const map = realMap()
    const zoom = map.getZoom()

    resizeMap(map, 1200, 418)

    expect(map.getZoom()).toBe(zoom)
    expectWholeTrailAndFreeZoom(map)
  })

  it('a rider who leaves the area after the first fit is followed there', async () => {
    const areaArrives = holdAreaBack()
    const { rerender } = render(<SosTrailMap points={TRAIL.slice(0, 1)} />)
    await areaArrives()
    const map = realMap()
    expect(map.getBounds().contains(NEWEST)).toBe(false)

    rerender(<SosTrailMap points={TRAIL} />)

    expect(map.getBounds().contains(NEWEST)).toBe(true)
  })
})
