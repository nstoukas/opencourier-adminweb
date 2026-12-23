import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { MapContainer, useMap, useMapEvents } from 'react-leaflet'
import { useTranslation } from 'react-i18next'
import { Minus, Plus } from '@phosphor-icons/react'
import { CoopTileLayer } from '@/components/map/CoopTileLayer'
import { cn } from '@/ui-shared-utils'
import 'leaflet/dist/leaflet.css'

export type Point = { latitude: number; longitude: number }

type Props = {
  id: string
  center: Point
  zoom: number
  // False until somebody has put the pin somewhere: it is drawn pale.
  placed: boolean
  wrong: boolean
  locked: boolean
  // The ids of the lines that say something about the map.
  describedBy?: string
  // Only after the admin moved the map, with the point now under the pin.
  onMove: (point: Point) => void
}

// Six decimals are about 10 cm.
export const rounded = (degrees: number) => Number(degrees.toFixed(6))

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']

// Leaflet reads `reset`, which places the exact centre and not the nearest whole pixel, but its types leave it out.
const EXACT: L.ZoomPanOptions & { reset: boolean } = { animate: false, reset: true }

// Keeps the map on `center`, and tells the admin's own moves apart from the map's (a zoom, a window made smaller): only
// a drag or an arrow key moves the pin.
function PinFollower({ center, zoom, locked, onMove }: Pick<Props, 'center' | 'zoom' | 'locked' | 'onMove'>) {
  const map = useMap()
  const byHand = useRef(false)
  // The point the pin stands on, also for the map's events between two draws.
  const point = useRef(center)
  const { latitude, longitude } = center

  // The point last told to the form, until the form has another.
  const told = useRef<Point | null>(null)

  // Back onto the pin's point, if the map stands more than so many pixels off it.
  const putBack = useCallback(
    (pixels: number) => {
      const pin = L.latLng(point.current.latitude, point.current.longitude)
      if (map.project(map.getCenter()).distanceTo(map.project(pin)) > pixels) map.setView(pin, map.getZoom(), EXACT)
    },
    [map],
  )

  useEffect(() => {
    // Our own words coming back: the map is there already, or the admin has moved it on since.
    if (told.current?.latitude === latitude && told.current.longitude === longitude) return
    told.current = null
    byHand.current = false
    point.current = { latitude, longitude }
    const metres = map.distance(map.getCenter(), [latitude, longitude])
    // More than a metre away: a place was chosen or the pin taken up, so the map also goes to that zoom.
    if (metres > 0) map.setView([latitude, longitude], metres > 1 ? zoom : map.getZoom(), EXACT)
  }, [map, latitude, longitude, zoom])

  useEffect(() => {
    for (const handler of [map.dragging, map.keyboard]) {
      if (locked) handler.disable()
      else handler.enable()
    }
  }, [map, locked])

  useMapEvents({
    dragstart: () => {
      byHand.current = true
    },
    // Only an arrow that the map moves for: not one pressed on a zoom button, nor with a key the browser uses itself.
    keydown: ({ originalEvent: { key, target, altKey, ctrlKey, metaKey } }) => {
      const moves = target === map.getContainer() && !altKey && !ctrlKey && !metaKey && map.keyboard.enabled()
      if (moves && ARROWS.includes(key)) byHand.current = true
    },
    moveend: () => {
      // The map's own move: a pinch can leave it some way off the pin. Not for a pixel: EXACT draws the whole map again.
      if (!byHand.current) return putBack(1)
      byHand.current = false
      const { lat, lng } = map.getCenter()
      told.current = { latitude: rounded(lat), longitude: rounded(lng) }
      point.current = told.current
      onMove(told.current)
    },
    // A map that changed size sits a pixel or two away from the pin.
    resize: () => putBack(0),
  })
  return null
}

// Zoom in and out, 48 px each: Leaflet's own are small and in English. At its end a button is off but keeps the
// keyboard's place (`aria-disabled`, not `disabled`).
function ZoomButtons() {
  const { t } = useTranslation()
  const map = useMap()
  const box = useRef<HTMLDivElement>(null)
  const read = useCallback(
    () => ({ canIn: map.getZoom() < map.getMaxZoom(), canOut: map.getZoom() > map.getMinZoom() }),
    [map],
  )
  const [{ canIn, canOut }, setZoom] = useState(read)
  // The same object at every draw (`useMemo`): a new one is taken off the map and put on again, and a zoom in between
  // would be missed. `zoomlevelschange`: the closest zoom comes with the map's own pictures.
  const events = useMemo(() => {
    const update = () => setZoom(read())
    return { zoomend: update, zoomlevelschange: update }
  }, [read])
  useMapEvents(events)
  useEffect(() => setZoom(read()), [read])
  // A press here is not a press on the map: a quick second one would also zoom by double click.
  useEffect(() => {
    if (box.current) L.DomEvent.disableClickPropagation(box.current)
  }, [])

  const button =
    'flex size-12 items-center justify-center rounded-full border bg-background hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-default aria-disabled:text-muted-foreground'
  return (
    <div ref={box} className="absolute right-2 top-2 z-[1000] flex flex-col gap-2">
      <button
        type="button"
        className={button}
        aria-label={t('partners.pickup.zoomIn')}
        aria-disabled={!canIn}
        onClick={() => (canIn ? map.zoomIn() : undefined)}
      >
        <Plus aria-hidden="true" className="size-5" />
      </button>
      <button
        type="button"
        className={button}
        aria-label={t('partners.pickup.zoomOut')}
        aria-disabled={!canOut}
        onClick={() => (canOut ? map.zoomOut() : undefined)}
      >
        <Minus aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}

// Spec 0105 (AC-10): the pin stands still in the middle and the map moves under it. Loaded only in the browser (`ssr:
// false`), because Leaflet needs `window`. `isolate` keeps Leaflet's high layers under the page's own bars.
export default function PinPicker({ id, center, zoom, placed, wrong, locked, describedBy, onMove }: Props) {
  const { t } = useTranslation()
  // MapContainer passes no aria props on, so they go on the map's own box once it is there.
  const [map, setMap] = useState<L.Map | null>(null)
  const name = t('partners.pickup.mapLabel')
  useEffect(() => {
    const box = map?.getContainer()
    if (!box) return
    box.setAttribute('role', 'application')
    box.setAttribute('aria-label', name)
    if (describedBy) box.setAttribute('aria-describedby', describedBy)
    else box.removeAttribute('aria-describedby')
  }, [map, name, describedBy])

  return (
    <div
      className={cn(
        'relative isolate h-64 w-full overflow-hidden rounded-md border lg:h-72',
        wrong ? 'border-2 border-destructive' : undefined,
      )}
    >
      <MapContainer
        id={id}
        ref={setMap}
        center={[center.latitude, center.longitude]}
        zoom={zoom}
        // Zooming keeps the middle where it is, so it never moves the pin.
        scrollWheelZoom="center"
        touchZoom="center"
        doubleClickZoom="center"
        boxZoom={false}
        // One press of an arrow key moves the pin 20 px on the ground as it is zoomed.
        keyboardPanDelta={20}
        zoomControl={false}
        className="h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {/* Not held inside the area: a wrong pin must show where it really is. */}
        <CoopTileLayer holdInsideArea={false} />
        <PinFollower center={center} zoom={zoom} locked={locked} onMove={onMove} />
        <ZoomButtons />
      </MapContainer>
      {/* Its tip marks the point. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 36"
        className={cn(
          'pointer-events-none absolute left-1/2 top-1/2 z-[1000] h-10 w-7 -translate-x-1/2 -translate-y-full',
          placed ? undefined : 'opacity-40',
        )}
      >
        <path
          d="M12 0C5.4 0 0 5.4 0 12c0 9 12 24 12 24s12-15 12-24C24 5.4 18.6 0 12 0z"
          className={cn('stroke-background', wrong ? 'fill-destructive' : 'fill-primary')}
          strokeWidth="1.5"
        />
        <circle cx="12" cy="12" r="4.5" className="fill-background" />
      </svg>
    </div>
  )
}
