import { booleanPointInPolygon } from '@turf/turf'
import type { Point } from './PinPicker'

// The shapes a saved area can have: the drawing as saved (a FeatureCollection), one Feature, or a bare shape.
type Shape = { type?: string; geometry?: Shape | null; features?: Shape[] }

// As the backend's `normalizeRegionForPostGIS`: every polygon of the drawing, or only its first shape when some of them
// are not plain polygons.
function polygonsOf(region: Shape | null | undefined): Shape[] {
  const shapes =
    region?.type === 'FeatureCollection'
      ? (region.features ?? []).flatMap((feature) => feature.geometry ?? [])
      : [region?.type === 'Feature' ? region.geometry : region].flatMap((shape) => shape ?? [])
  const used = shapes.every((shape) => shape.type === 'Polygon') ? shapes : shapes.slice(0, 1)
  return used.filter((shape) => shape.type === 'Polygon' || shape.type === 'MultiPolygon')
}

// Spec 0105 (AC-14): whether orders from this point would be refused for being outside the co-op's area. The backend's
// `isPositionInRegion` rules at quote time; as there, no area, or a shape it does not know, means everywhere is served.
export function isOutsideArea(region: unknown, point: Point): boolean {
  const polygons = polygonsOf(region as Shape | null | undefined)
  if (polygons.length === 0) return false
  return !polygons.some((polygon) =>
    // The settings hold the area as `unknown`, so TypeScript has to be told it is a shape turf can read.
    booleanPointInPolygon([point.longitude, point.latitude], polygon as Parameters<typeof booleanPointInPolygon>[1]),
  )
}
