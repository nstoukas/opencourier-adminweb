import { CircleMarker, MapContainer } from 'react-leaflet'
import { CoopTileLayer } from '@/components/map/CoopTileLayer'
import 'leaflet/dist/leaflet.css'

type Props = {
  latitude: number
  longitude: number
}

// Spec 0024 (AC-4): where riders are sent to collect, so a representative can spot a wrong pin
// before a rider does. Read only: no dragging, no scroll zoom. A CircleMarker needs no icon file,
// so it avoids Leaflet's broken default icon under webpack. The background is the co-op's own map (spec 0077).
// Loaded only in the browser (the page imports it with `ssr: false`), because Leaflet needs `window`.
export default function PickupPinMap({ latitude, longitude }: Props) {
  return (
    <div className="relative z-0 h-48 w-full overflow-hidden rounded-lg border" data-testid="pickup-pin-map">
      <MapContainer
        center={[latitude, longitude]}
        zoom={16}
        scrollWheelZoom={false}
        dragging={false}
        style={{ height: '100%', width: '100%' }}
      >
        {/* Not held inside the area: a pin outside it is the mistake this map is here to show. */}
        <CoopTileLayer holdInsideArea={false} />
        <CircleMarker
          center={[latitude, longitude]}
          radius={9}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2f2f2f', fillOpacity: 1 }}
        />
      </MapContainer>
    </div>
  )
}
