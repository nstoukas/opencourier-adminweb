import type { Point } from './PinPicker'

// The shapes a saved area can have: the drawing as saved (a FeatureCollection), one Feature, or a bare shape.
type Shape = { type?: string; coordinates?: unknown; geometry?: Shape | null; features?: Shape[] }

// As the backend's `normalizeRegionForPostGIS`: every polygon of the drawing, or only its first shape when some of them
// are not plain polygons.
function polygonsOf(region: Shape | null | undefined): number[][][][] {
  const shapes =
    region?.type === 'FeatureCollection'
      ? (region.features ?? []).flatMap((feature) => feature.geometry ?? [])
      : [region?.type === 'Feature' ? region.geometry : region].flatMap((shape) => shape ?? [])
  const used = shapes.every((shape) => shape.type === 'Polygon') ? shapes : shapes.slice(0, 1)
  return used.flatMap(({ type, coordinates }) => {
    // The settings hold the area as `unknown`, so what a shape's type promises is said here by hand.
    if (type === 'Polygon') return [coordinates as number[][][]]
    return type === 'MultiPolygon' ? (coordinates as number[][][][]) : []
  })
}

// Whether a line drawn from the point to the east crosses the ring an odd number of times, which means it is inside. The
// same sum as the server's `isPointInRing`, and not a library's, so a ring drawn badly by hand gets the same answer.
function isInRing({ latitude, longitude }: Point, ring: number[][]): boolean {
  if (ring.length < 3) return false
  let inside = false
  ring.forEach((corner, i) => {
    // The types promise a corner, but the area is whatever was saved.
    const [x1, y1] = (corner as number[] | null) ?? []
    const [x2, y2] = ring[i === 0 ? ring.length - 1 : i - 1] ?? []
    if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) return
    const crosses = y1 > latitude !== y2 > latitude && longitude < ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1
    if (crosses) inside = !inside
  })
  return inside
}

// A polygon is its outer ring and then its holes.
const isInPolygon = (point: Point, [outer, ...holes]: number[][][]): boolean =>
  !!outer && isInRing(point, outer) && !holes.some((hole) => isInRing(point, hole))

// Spec 0105 (AC-14): whether orders from this point would be refused for being outside the co-op's area. The backend's
// `isPositionInRegion` rules at quote time; as there, no area, or a shape it does not know, means everywhere is served.
export function isOutsideArea(region: unknown, point: Point): boolean {
  const polygons = polygonsOf(region as Shape | null | undefined)
  return polygons.length > 0 && !polygons.some((polygon) => isInPolygon(point, polygon))
}
