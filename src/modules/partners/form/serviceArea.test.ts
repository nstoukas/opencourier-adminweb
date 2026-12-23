// Spec 0105 (AC-14): "a pin outside the area the co-op serves", by the server's rule (`isPositionInRegion`) for every
// shape of area. Each case says what must hold; the last block asks the backend's own function the same questions.
import fs from 'fs'
import path from 'path'
import { getBackendPaths, loadBackendSharedFile, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import { isOutsideArea } from './serviceArea'

// A closed square ring, as GeoJSON keeps it: [longitude, latitude].
const ring = (west: number, south: number, east: number, north: number) => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
]
const at = (longitude: number, latitude: number) => ({ latitude, longitude })

const VOLOS = { type: 'Polygon', coordinates: [ring(22.88, 39.33, 23.02, 39.41)] }
const LARISA = { type: 'Polygon', coordinates: [ring(22.38, 39.6, 22.46, 39.66)] }
const BOTH = { type: 'MultiPolygon', coordinates: [VOLOS.coordinates, LARISA.coordinates] }
const HOLED = { type: 'Polygon', coordinates: [ring(22.88, 39.33, 23.02, 39.41), ring(22.93, 39.35, 22.97, 39.37)] }
const POINT = { type: 'Point', coordinates: [22.95, 39.36] }
// Rings drawn badly by hand: only two corners, and four that do not come back to the first.
const TWO_POINTS = { type: 'Polygon', coordinates: [ring(22.88, 39.33, 23.02, 39.41).slice(0, 2)] }
const NOT_CLOSED = { type: 'Polygon', coordinates: [ring(22.88, 39.33, 23.02, 39.41).slice(0, 4)] }
// A corner saved as `null`, which the types do not allow but a saved drawing can hold. Both sides of it are then left out.
const [sw, se, ne, nw] = ring(22.88, 39.33, 23.02, 39.41)
const NULL_SOUTH = { type: 'Polygon', coordinates: [[sw, null, se, ne, nw, sw]] }
const NULL_EAST = { type: 'Polygon', coordinates: [[sw, se, null, ne, nw, sw]] }
const feature = (geometry: unknown) => ({ type: 'Feature', properties: {}, geometry })
const collection = (...geometries: unknown[]) => ({ type: 'FeatureCollection', features: geometries.map(feature) })

const inVolos = at(22.9, 39.39)
const inLarisa = at(22.42, 39.63)
const inHole = at(22.95, 39.36)
const inAthens = at(23.73, 37.98)
// Latitude and longitude the wrong way round.
const swapped = at(39.3622, 22.9425)
const POINTS = [inVolos, inLarisa, inHole, inAthens, swapped]

const SHAPES: [string, unknown, boolean[]][] = [
  // name, area, outside for each of POINTS
  ['a bare polygon', VOLOS, [false, true, false, true, true]],
  ['a multipolygon', BOTH, [false, false, false, true, true]],
  ['a polygon with a hole', HOLED, [false, true, true, true, true]],
  ['a ring of two points: nobody is inside', TWO_POINTS, [true, true, true, true, true]],
  ['a ring of four points that is not closed', NOT_CLOSED, [false, true, false, true, true]],
  ['a null corner on a side the line to the east never crosses', NULL_SOUTH, [false, true, false, true, true]],
  ['a null corner that leaves out the east side', NULL_EAST, [true, true, true, true, true]],
  ['one feature', feature(VOLOS), [false, true, false, true, true]],
  ['a drawing of one polygon', collection(VOLOS), [false, true, false, true, true]],
  ['a drawing of two polygons', collection(VOLOS, LARISA), [false, false, false, true, true]],
  ['a drawing of one multipolygon', collection(BOTH), [false, false, false, true, true]],
  ['a drawing with an empty shape first', collection(null, VOLOS), [false, true, false, true, true]],
  ['a polygon and then a point: the first only', collection(LARISA, POINT), [true, false, true, true, true]],
  ['a multipolygon and then a polygon: the first only', collection(BOTH, LARISA), [false, false, false, true, true]],
  ['a point and then a polygon: not checked', collection(POINT, VOLOS), [false, false, false, false, false]],
  ['a shape the server does not check', POINT, [false, false, false, false, false]],
  ['a feature of such a shape', feature(POINT), [false, false, false, false, false]],
  ['a drawing with nothing in it', collection(), [false, false, false, false, false]],
  ['a drawing with only empty shapes', collection(null), [false, false, false, false, false]],
  ['no area', null, [false, false, false, false, false]],
  ['settings not loaded', undefined, [false, false, false, false, false]],
  ['an empty object', {}, [false, false, false, false, false]],
]

describe('isOutsideArea, for every shape of area (AC-14)', () => {
  it.each(SHAPES)('%s', (_, area, outside) => {
    expect(POINTS.map((point) => isOutsideArea(area, point))).toEqual(outside)
  })
})

// The backend beside this repo (OPENCOURIER_BACKEND_DIR moves it), with the skip rules the copy checks share.
const paths = getBackendPaths()
const theirFile = path.join(paths.backendDir, 'src/utils/geoJsonUtils.ts')
if (paths.shouldSkip) warnBackendAbsentOnce(paths.backendDir, 'the comparison with isPositionInRegion')

type Server = { isPositionInRegion: (region: unknown, position: ReturnType<typeof at>) => boolean }

const compare = paths.shouldSkip ? describe.skip : describe
compare('the page and the backend’s isPositionInRegion agree (AC-14)', () => {
  let server: Server
  beforeAll(() => {
    expect(fs.existsSync(theirFile)).toBe(true)
    server = loadBackendSharedFile<Server>(theirFile)
  })

  // A grid over both towns and their surroundings, off every edge (a point exactly on a line is nobody's case).
  const grid = [...POINTS]
  for (let lon = 22.3025; lon < 23.2; lon += 0.0171) {
    for (let lat = 39.2511; lat < 39.72; lat += 0.0131) grid.push(at(lon, lat))
  }

  it.each(SHAPES)('%s', (_, area) => {
    const differing = grid.filter((point) => isOutsideArea(area, point) === server.isPositionInRegion(area, point))
    // `isOutsideArea` is the opposite of the server's answer, so the two are never equal.
    expect(differing).toEqual([])
  })
})
