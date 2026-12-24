import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../test-utils/machineIds'
import React from 'react'
import { render, screen } from '@testing-library/react'
import DispatchMap from './DispatchMap'
import type { DispatchMapDto } from '@/backend-admin-sdk'
import { BUSY_COLOR, FREE_COLOR, WAITING_COLOR } from './dispatchDisplay'

const mockFitBounds = jest.fn()
const mockMap = {
  fitBounds: (...args: unknown[]) => mockFitBounds(...args),
}

jest.mock('react-leaflet', () => ({
  MapContainer: ({ children, center, zoom }: any) => (
    <div data-testid="map-container" data-center={JSON.stringify(center)} data-zoom={zoom}>
      {children}
    </div>
  ),
  CircleMarker: ({ center, pathOptions, children }: any) => (
    <div
      data-testid="circle-marker"
      data-center={JSON.stringify(center)}
      data-fill-color={pathOptions?.fillColor}
      data-color={pathOptions?.color}
      data-fill-opacity={pathOptions?.fillOpacity}
      data-weight={pathOptions?.weight}
      data-radius={pathOptions?.radius}
    >
      {children}
    </div>
  ),
  Marker: ({ position, icon, children }: any) => (
    <div
      data-testid="waiting-marker"
      data-position={JSON.stringify(position)}
      data-icon-html={icon?.options?.html}
    >
      {children}
    </div>
  ),
  Popup: ({ children }: any) => <div data-testid="popup">{children}</div>,
  useMap: () => mockMap,
}))

jest.mock('leaflet/dist/leaflet.css', () => ({}))
// The co-op's map layer has its own tests; here it is a stub (the plugin's dependencies are ES modules that
// next/jest does not transform). `data-hold` says whether the map is held inside the area.
jest.mock('protomaps-leaflet', () => ({ leafletLayer: jest.fn() }))
jest.mock('../../components/map/CoopTileLayer', () => ({
  ...jest.requireActual('../../components/map/CoopTileLayer'),
  CoopTileLayer: ({ holdInsideArea }: { holdInsideArea: boolean }) => (
    <div data-testid="coop-tile-layer" data-hold={String(holdInsideArea)} />
  ),
}))

describe('DispatchMap (spec 0034, AC-11, AC-13, AC-18)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  const sampleMapData: DispatchMapDto = {
    couriers: [
      {
        id: 'c-free',
        name: 'Alex Free',
        latitude: 39.362,
        longitude: 22.942,
        state: 'FREE',
        carrying: [],
      },
      {
        id: 'c-busy',
        name: 'Maria Busy',
        latitude: 39.37,
        longitude: 22.95,
        state: 'BUSY',
        carrying: [
          { deliveryId: 'del-carried-1', orderReference: 'ORD1', offered: false },
          { deliveryId: 'del-offered-2', orderReference: 'ORD2', offered: true },
        ],
      },
    ],
    waitingDeliveries: [
      {
        deliveryId: 'del-wait-1',
        orderReference: 'WAIT1',
        latitude: 39.365,
        longitude: 22.945,
      },
    ],
  }

  const sampleRegion = {
    type: 'Polygon',
    coordinates: [
      [
        [22.94, 39.36],
        [22.96, 39.38],
      ],
    ],
  }

  // Spec 0101 (AC-8): the three marks differ by shape, so colour is not needed to tell them apart.
  it('draws a free rider as a ring that is white inside, a busy one as a filled dot and a waiting order as a square', () => {
    render(<DispatchMap map={sampleMapData} region={sampleRegion} />)
    const [free, busy] = screen.getAllByTestId('circle-marker')

    // A ring: white inside, a coloured edge. Filled, so a click anywhere on it opens the popup.
    expect(free).toHaveAttribute('data-fill-color', '#ffffff')
    expect(free).toHaveAttribute('data-fill-opacity', '1')
    expect(free).toHaveAttribute('data-color', FREE_COLOR)
    // A dot: its colour all through, with a thinner white edge than the ring's.
    expect(busy).toHaveAttribute('data-fill-color', BUSY_COLOR)
    expect(busy).toHaveAttribute('data-fill-opacity', '1')
    expect(busy).toHaveAttribute('data-color', '#ffffff')
    expect(Number(free?.getAttribute('data-weight'))).toBeGreaterThan(Number(busy?.getAttribute('data-weight')))

    // A square: as wide as high, its corners far from round.
    const mark = document.createElement('div')
    mark.innerHTML = screen.getByTestId('waiting-marker').getAttribute('data-icon-html') ?? ''
    const square = (mark.firstElementChild as HTMLElement).style
    expect(square.width).toBe(square.height)
    expect(parseInt(square.borderRadius, 10)).toBeLessThan(parseInt(square.width, 10) / 3)
    // No words painted on it.
    expect(mark.textContent).toBe('')
  })

  it("keeps today's three colours", () => {
    expect([FREE_COLOR, BUSY_COLOR, WAITING_COLOR]).toEqual(['#2f7d4f', '#2f3237', '#c8453e'])
  })

  it('is at least 420 px high, and 560 px from 1280 px', () => {
    render(<DispatchMap map={sampleMapData} region={sampleRegion} />)
    expect(screen.getByTestId('dispatch-map')).toHaveClass('h-[420px]', 'xl:h-[560px]')
  })

  // AL-07, AL-08: a name shows only after a click, and nothing but riders and waiting orders is marked.
  it('paints no names on the map and no other marks than one per rider and waiting order', () => {
    render(<DispatchMap map={sampleMapData} region={sampleRegion} />)
    expect(screen.getAllByTestId('circle-marker')).toHaveLength(sampleMapData.couriers.length)
    expect(screen.getAllByTestId('waiting-marker')).toHaveLength(sampleMapData.waitingDeliveries.length)
    for (const name of ['Alex Free', 'Maria Busy']) {
      expect(screen.getByText(name).closest('[data-testid="popup"]')).not.toBeNull()
    }
  })

  it('draws free and busy courier markers and waiting delivery markers separately (AC-11)', () => {
    render(<DispatchMap map={sampleMapData} region={sampleRegion} />)

    // Two circle markers for the couriers
    const circleMarkers = screen.getAllByTestId('circle-marker')
    expect(circleMarkers).toHaveLength(2)

    // Free courier marker has FREE_COLOR, on its ring (spec 0101, AC-8: white inside)
    expect(circleMarkers[0]).toHaveAttribute('data-color', FREE_COLOR)
    expect(circleMarkers[0]).toHaveAttribute('data-center', JSON.stringify([39.362, 22.942]))

    // Busy courier marker has BUSY_COLOR
    expect(circleMarkers[1]).toHaveAttribute('data-fill-color', BUSY_COLOR)
    expect(circleMarkers[1]).toHaveAttribute('data-center', JSON.stringify([39.37, 22.95]))

    // One marker for the waiting delivery with WAITING_COLOR in icon html
    const waitingMarker = screen.getByTestId('waiting-marker')
    expect(waitingMarker).toHaveAttribute('data-position', JSON.stringify([39.365, 22.945]))
    expect(waitingMarker.getAttribute('data-icon-html')).toContain(WAITING_COLOR)
  })

  it('courier popup shows rider name and carried deliveries, with offered marked "offered" (AC-13)', () => {
    render(<DispatchMap map={sampleMapData} region={sampleRegion} />)

    // Rider 1 popup
    expect(screen.getByText('Alex Free')).toBeInTheDocument()

    // Rider 2 popup
    expect(screen.getByText('Maria Busy')).toBeInTheDocument()

    // Carried delivery link
    const carriedLink = screen.getByRole('link', { name: '#ORD1' })
    expect(carriedLink).toHaveAttribute('href', '/deliveries/del-carried-1')
    expect(carriedLink.parentElement?.textContent).toBe('#ORD1')

    // Offered delivery link with " offered" suffix
    const offeredLink = screen.getByRole('link', { name: '#ORD2' })
    expect(offeredLink).toHaveAttribute('href', '/deliveries/del-offered-2')
    expect(offeredLink.parentElement?.textContent).toBe('#ORD2 offered')

    // Waiting delivery popup link
    const waitLink = screen.getByRole('link', { name: '#WAIT1' })
    expect(waitLink).toHaveAttribute('href', '/deliveries/del-wait-1')
  })

  it('falls back to "Delivery" when orderReference is null', () => {
    const mapWithoutRef: DispatchMapDto = {
      couriers: [
        {
          id: 'c-noref',
          name: 'Nikos',
          latitude: 39.36,
          longitude: 22.94,
          state: 'BUSY',
          carrying: [{ deliveryId: 'del-noref', orderReference: null, offered: false }],
        },
      ],
      waitingDeliveries: [
        {
          deliveryId: 'del-wait-noref',
          orderReference: null,
          latitude: 39.361,
          longitude: 22.941,
        },
      ],
    }

    render(<DispatchMap map={mapWithoutRef} region={sampleRegion} />)

    const deliveryLinks = screen.getAllByRole('link', { name: 'Delivery' })
    expect(deliveryLinks).toHaveLength(2)
    expect(deliveryLinks[0]).toHaveAttribute('href', '/deliveries/del-noref')
    expect(deliveryLinks[1]).toHaveAttribute('href', '/deliveries/del-wait-noref')
  })

  it('fits map to service area bounds once without repeating on re-render', () => {
    const { rerender } = render(<DispatchMap map={sampleMapData} region={sampleRegion} />)

    expect(mockFitBounds).toHaveBeenCalledTimes(1)
    expect(mockFitBounds).toHaveBeenCalledWith(
      [
        [39.36, 22.94],
        [39.38, 22.96],
      ],
      { padding: [16, 16] }
    )

    // Re-render with updated couriers and the same region
    rerender(
      <DispatchMap
        map={{ ...sampleMapData, couriers: sampleMapData.couriers.slice(0, 1) }}
        region={{ ...sampleRegion }}
      />
    )

    // fitBounds must NOT be called again (dispatcher zoom preserved)
    expect(mockFitBounds).toHaveBeenCalledTimes(1)
  })

  // Spec 0077, AC-4 and value 3: the dispatch map is never held inside the area, so a rider outside town
  // stays on screen over the plain background.
  it('draws the co-op map not held inside the area, and no TileLayer (spec 0077, AC-4, AC-7)', () => {
    render(<DispatchMap map={sampleMapData} region={sampleRegion} />)

    const layers = screen.getAllByTestId('coop-tile-layer')
    expect(layers).toHaveLength(1)
    expect(layers[0]).toHaveAttribute('data-hold', 'false')
  })

  it('draws a rider far outside the area like any other (spec 0077, AC-4)', () => {
    const outside: DispatchMapDto = {
      couriers: [
        { id: 'c-far', name: 'Far Rider', latitude: 40.64, longitude: 22.94, state: 'BUSY', carrying: [] },
      ],
      waitingDeliveries: [],
    }

    render(<DispatchMap map={outside} region={sampleRegion} />)

    const marker = screen.getByTestId('circle-marker')
    expect(marker).toHaveAttribute('data-center', JSON.stringify([40.64, 22.94]))
    expect(screen.getByText('Far Rider')).toBeInTheDocument()
  })

  it('draws no polyline, trail, earlier position, or position age (AC-13, AC-18)', () => {
    const { container } = render(<DispatchMap map={sampleMapData} region={sampleRegion} />)

    expect(screen.queryByTestId('polyline')).toBeNull()
    expect(screen.queryByTestId('trail')).toBeNull()
    // No timing or age strings like "min ago", "sec ago", "speed", "km/h"
    expect(container.textContent).not.toMatch(/(?:ago|speed|km\/h|m\/s|accuracy)/i)
  })

  it('replaces state cleanly on poll update with no accumulation or persistent storage (AC-18)', () => {
    const setItemSpy = jest.spyOn(Storage.prototype, 'setItem')

    const firstAnswer: DispatchMapDto = {
      couriers: [
        {
          id: 'c-rider-alpha',
          name: 'Rider Alpha',
          latitude: 39.36,
          longitude: 22.94,
          state: 'FREE',
          carrying: [],
        },
      ],
      waitingDeliveries: [],
    }

    const { rerender } = render(<DispatchMap map={firstAnswer} region={sampleRegion} />)

    expect(screen.getByText('Rider Alpha')).toBeInTheDocument()
    expect(screen.getAllByTestId('circle-marker')).toHaveLength(1)

    // Second poll answer: Rider Alpha is gone, Rider Beta is present
    const secondAnswer: DispatchMapDto = {
      couriers: [
        {
          id: 'c-rider-beta',
          name: 'Rider Beta',
          latitude: 39.37,
          longitude: 22.95,
          state: 'BUSY',
          carrying: [],
        },
      ],
      waitingDeliveries: [],
    }

    rerender(<DispatchMap map={secondAnswer} region={sampleRegion} />)

    // Rider Alpha's position and popup are completely gone
    expect(screen.queryByText('Rider Alpha')).toBeNull()
    // Rider Beta is present
    expect(screen.getByText('Rider Beta')).toBeInTheDocument()
    expect(screen.getAllByTestId('circle-marker')).toHaveLength(1)

    // No localStorage or sessionStorage writes
    expect(setItemSpy).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)

    setItemSpy.mockRestore()
  })

  it('renders "(two orders together)" in courier popup when carrying job has paired: true (spec 0048, AC-12)', () => {
    const mapWithPaired: DispatchMapDto = {
      couriers: [
        {
          id: 'c-paired',
          name: 'Yannis Paired',
          latitude: 39.362,
          longitude: 22.942,
          state: 'BUSY',
          carrying: [
            { deliveryId: 'del-p1', orderReference: 'ORD-P1', offered: false, paired: true },
            { deliveryId: 'del-p2', orderReference: 'ORD-P2', offered: true, paired: true },
          ],
        },
        {
          id: 'c-single',
          name: 'Eleni Single',
          latitude: 39.37,
          longitude: 22.95,
          state: 'BUSY',
          carrying: [
            { deliveryId: 'del-s1', orderReference: 'ORD-S1', offered: false },
          ],
        },
      ],
      waitingDeliveries: [],
    }

    render(<DispatchMap map={mapWithPaired} region={sampleRegion} />)

    const popups = screen.getAllByTestId('popup')
    expect(popups).toHaveLength(2)

    // Yannis has both jobs marked with "(two orders together)"
    expect(popups[0]).toHaveTextContent('#ORD-P1 (two orders together)')
    expect(popups[0]).toHaveTextContent('#ORD-P2 offered (two orders together)')

    // Eleni has single job without "(two orders together)"
    expect(popups[1]).toHaveTextContent('#ORD-S1')
    expect(popups[1]).not.toHaveTextContent('(two orders together)')
  })
})

describe('the popups name an order as every screen does (row 397)', () => {
  const at = { latitude: 39.36, longitude: 22.94 }
  const order = (deliveryId: string, orderReference: string | null) => ({ deliveryId, orderReference })
  const orders = [order(LEG_ID, SPLIT_REFERENCE), order(BARE_ID, QUOTE_ID), order('del-ordinary', 'ORD-1'), order('del-none', null)]
  const names = ['#T358-B · nxykvk', '#q2w3er', '#ORD-1', 'Delivery']

  it.each(['carried', 'waiting'])('%s deliveries', (kind) => {
    const map = {
      couriers:
        kind === 'carried'
          ? [{ id: 'c', name: 'Maria', state: 'BUSY', ...at, carrying: orders.map((o) => ({ ...o, offered: false })) }]
          : [],
      waitingDeliveries: kind === 'waiting' ? orders.map((o) => ({ ...o, ...at })) : [],
    } as unknown as DispatchMapDto
    render(<DispatchMap map={map} region={null} />)
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(names)
    expectNoMachineId()
  })
})
